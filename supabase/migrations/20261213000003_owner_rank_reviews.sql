begin;

create table public.owner_ranking_exclusions (
  event_type text not null check (event_type in ('gift','tap')),
  event_id uuid not null,
  audit_id uuid not null references public.owner_audit_events(id),
  primary key(event_type,event_id)
);
alter table public.owner_ranking_exclusions enable row level security;
revoke all on public.owner_ranking_exclusions from public,anon,authenticated,service_role;
grant select on public.owner_ranking_exclusions to service_role;

create function public.owner_apply_ranking_review_v1(
  p_actor_user_id uuid,p_idempotency_key uuid,p_operation text,p_target_id uuid,p_reason text
) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  event_kind text;
  excluding boolean;
  existing public.owner_audit_events%rowtype;
  receipt uuid;
  replay boolean;
begin
  if not exists(select from public.owner_command_principals p join public.account_roles r using(user_id)
      where p.user_id=p_actor_user_id and r.role='owner') or (select count(*) from public.owner_command_principals)<>2 then
    raise exception 'Verified owner required' using errcode='42501';
  end if;
  if p_operation is null or p_operation not in ('exclude_gift_entry','restore_gift_entry','exclude_tap_entry','restore_tap_entry')
    or p_target_id is null or p_idempotency_key is null or length(trim(coalesce(p_reason,''))) not between 12 and 600 then
    raise exception 'Invalid evidence-based ranking review' using errcode='22023';
  end if;
  event_kind:=split_part(p_operation,'_',2);
  excluding:=split_part(p_operation,'_',1)='exclude';
  perform pg_advisory_xact_lock(hashtextextended(p_idempotency_key::text,0));
  select * into existing from public.owner_audit_events where idempotency_key=p_idempotency_key;
  replay:=found;
  if replay then
    if existing.actor_user_id<>p_actor_user_id or existing.operation<>p_operation
      or existing.target_id is distinct from p_target_id or existing.reason<>trim(p_reason) or existing.outcome<>'applied' then
      raise exception 'Command key conflict' using errcode='22023';
    end if;
    receipt:=existing.id;
  else
    -- Lock the source record so competing review decisions serialize. No gift
    -- funding, tap evidence, purchase, score or user record is rewritten.
    if event_kind='gift' then
      perform 1 from public.gift_events where id=p_target_id for update;
    else
      perform 1 from public.live_tap_batches where id=p_target_id for update;
    end if;
    if not found then raise exception 'Ranking evidence not found' using errcode='P0002'; end if;
    if excluding = (exists(select from public.owner_ranking_exclusions where event_type=event_kind and event_id=p_target_id)) then
      raise exception 'Decision already in effect' using errcode='22023';
    end if;
    insert into public.owner_audit_events(actor_user_id,section,operation,target_type,target_id,reason,outcome,result,idempotency_key)
      values(p_actor_user_id,'reports',p_operation,event_kind,p_target_id,trim(p_reason),'applied',
        case when excluding then 'excluded' else 'restored' end,p_idempotency_key) returning id into receipt;
    if excluding then
      insert into public.owner_ranking_exclusions values(event_kind,p_target_id,receipt);
    else
      delete from public.owner_ranking_exclusions where event_type=event_kind and event_id=p_target_id;
    end if;
  end if;
  return jsonb_build_object('applied',true,'recorded',true,'replayed',replay,'auditId',receipt,
    'operation',p_operation,'targetId',p_target_id,'idempotencyKey',p_idempotency_key);
end;
$$;
revoke all on function public.owner_apply_ranking_review_v1(uuid,uuid,text,uuid,text) from public,anon,authenticated;
grant execute on function public.owner_apply_ranking_review_v1(uuid,uuid,text,uuid,text) to service_role;

-- Adapted from the Top 100 UTC ranking contract on PR #101.
-- Build 47 UTC leaderboard correction: isolated ranking read API only.
-- Legacy '24h' and '7d' clients now mean UTC calendar day / Sunday-start week.
-- Preserve existing app meanings: Supporters = legitimate cash-backed gifts; Pulse = eligible Fametaps.
-- Creators = eligible host Fametaps; follower count is secondary. Owner approval is required to change category meanings.
-- No wallet, payout, ledger, gift issuance, or tap issuance mutations.
create or replace function public.get_fameverse_rankings_v2(
  p_kind text,
  p_window text default '24h',
  p_limit integer default 100
)
returns table(
  rank_position integer,
  user_id uuid,
  username text,
  display_name text,
  avatar_url text,
  score bigint,
  secondary bigint
)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_kind text := lower(trim(coalesce(p_kind, '')));
  v_window text := lower(trim(coalesce(p_window, '24h')));
  v_limit integer := greatest(1, least(coalesce(p_limit, 100), 100));
  v_since timestamptz;
begin
  if auth.uid() is null then
    raise exception 'authentication required';
  end if;

  v_since := case v_window
    when '24h' then date_trunc('day', now() at time zone 'UTC') at time zone 'UTC'
    when 'daily' then date_trunc('day', now() at time zone 'UTC') at time zone 'UTC'
    when '7d' then (date_trunc('week', (now() at time zone 'UTC') + interval '1 day') - interval '1 day') at time zone 'UTC'
    when 'weekly' then (date_trunc('week', (now() at time zone 'UTC') + interval '1 day') - interval '1 day') at time zone 'UTC'
    when 'all_time' then '-infinity'::timestamptz
    else null
  end;

  if v_since is null then
    raise exception 'unsupported ranking window';
  end if;

  if v_kind = 'supporters' then
    return query
    with totals as (
      select
        g.sender_user_id as ranked_user_id,
        coalesce(sum(f.cash_backed_coins), 0)::bigint as ranked_score,
        coalesce(sum(floor(g.quantity::numeric * f.cash_backed_coins / nullif(f.cash_backed_coins + f.promo_coins,0))), 0)::bigint as ranked_secondary
      from public.gift_events g
      join public.gift_funding_breakdowns f on f.gift_event_id = g.id
      where g.created_at >= v_since
        and not exists(select from public.owner_ranking_exclusions e where e.event_type='gift' and e.event_id=g.id)
        and g.sender_user_id is not null
        and g.recipient_user_id is not null
        and g.sender_user_id <> g.recipient_user_id
        and f.cash_backed_coins > 0
      group by g.sender_user_id
    ), ranked as (
      select
        row_number() over (
          order by t.ranked_score desc, t.ranked_secondary desc, t.ranked_user_id
        )::integer as pos,
        t.*
      from totals t
      where t.ranked_score > 0
    )
    select
      r.pos,
      r.ranked_user_id,
      p.username,
      coalesce(
        nullif(trim(p.display_name), ''),
        nullif(trim(p.username), ''),
        'Fameverse User'
      ),
      p.avatar_url,
      r.ranked_score,
      r.ranked_secondary
    from ranked r
    join public.profiles p on p.id = r.ranked_user_id
    order by r.pos
    limit v_limit;
    return;
  end if;

  if v_kind = 'pulse' then
    return query
    with totals as (
      select
        b.actor_user_id as ranked_user_id,
        coalesce(sum(b.eligible_tap_count), 0)::bigint as ranked_score,
        coalesce(sum(b.raw_tap_count), 0)::bigint as ranked_secondary
      from public.live_tap_batches b
      where b.created_at >= v_since
        and not exists(select from public.owner_ranking_exclusions e where e.event_type='tap' and e.event_id=b.id)
      group by b.actor_user_id
    ), ranked as (
      select
        row_number() over (
          order by t.ranked_score desc, t.ranked_secondary desc, t.ranked_user_id
        )::integer as pos,
        t.*
      from totals t
      where t.ranked_score > 0
    )
    select
      r.pos,
      r.ranked_user_id,
      p.username,
      coalesce(
        nullif(trim(p.display_name), ''),
        nullif(trim(p.username), ''),
        'Fameverse User'
      ),
      p.avatar_url,
      r.ranked_score,
      r.ranked_secondary
    from ranked r
    join public.profiles p on p.id = r.ranked_user_id
    order by r.pos
    limit v_limit;
    return;
  end if;

  if v_kind = 'creators' then
    return query
    with totals as (
      select
        lr.host_user_id as ranked_user_id,
        coalesce(sum(b.eligible_tap_count), 0)::bigint as ranked_score
      from public.live_rooms lr
      join public.live_tap_batches b on b.room_id = lr.id
      where b.created_at >= v_since
        and not exists(select from public.owner_ranking_exclusions e where e.event_type='tap' and e.event_id=b.id)
        and lr.host_user_id is not null
      group by lr.host_user_id
    ), followers as (
      select f.following_id as ranked_user_id, count(*)::bigint as follower_count
      from public.follows f
      group by f.following_id
    ), ranked as (
      select row_number() over (
        order by t.ranked_score desc, t.ranked_user_id
      )::integer as pos, t.*
      from totals t
      where t.ranked_score > 0
    )
    select
      r.pos, r.ranked_user_id, p.username,
      coalesce(nullif(trim(p.display_name), ''), nullif(trim(p.username), ''), 'Fameverse Creator'),
      p.avatar_url, r.ranked_score, coalesce(f.follower_count, 0)::bigint
    from ranked r
    join public.profiles p on p.id = r.ranked_user_id
    left join followers f on f.ranked_user_id = r.ranked_user_id
    order by r.pos limit v_limit;
    return;
  end if;

  raise exception 'unsupported ranking kind';
end;
$function$;

revoke all on function public.get_fameverse_rankings_v2(text, text, integer) from public;
grant execute on function public.get_fameverse_rankings_v2(text, text, integer) to authenticated;
grant execute on function public.get_fameverse_rankings_v2(text, text, integer) to service_role;


-- Calendar metadata accompanies the read in the same transaction as its scores.
create function public.get_fameverse_calendar_report_v1(p_kind text,p_window text,p_limit integer)
returns jsonb language sql stable security invoker set search_path='' as $$
  with boundary as (
    select case p_window
      when '24h' then date_trunc('day',now() at time zone 'UTC') + interval '1 day'
      when '7d' then date_trunc('week',(now() at time zone 'UTC') + interval '1 day') + interval '6 days'
    end at time zone 'UTC' as next_reset)
  select jsonb_build_object('nextReset',boundary.next_reset,
    'items',coalesce((select jsonb_agg(to_jsonb(r) order by r.rank_position) from
      public.get_fameverse_rankings_v2(p_kind,p_window,p_limit) r),'[]'::jsonb)) from boundary;
$$;
revoke all on function public.get_fameverse_calendar_report_v1(text,text,integer) from public,anon;
grant execute on function public.get_fameverse_calendar_report_v1(text,text,integer) to authenticated;
commit;
