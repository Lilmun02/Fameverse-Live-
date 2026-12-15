-- STAGED RELEASE CANDIDATE ONLY. Do not apply to production until native/PWA
-- compatibility, provider session evidence integration and database tests pass.
begin;
create schema if not exists fv_first_verse_private;
revoke all on schema fv_first_verse_private from public, anon, authenticated;
grant usage on schema fv_first_verse_private to service_role;

create table fv_first_verse_private.story_retention_receipts (
  story_id uuid primary key references public.creator_stories(id) on delete cascade,
  actor uuid not null references auth.users(id) on delete cascade,
  published_at timestamptz not null,
  object_id uuid not null,
  object_version text not null,
  media_sha256 text not null,
  verified_at timestamptz not null
);
alter table fv_first_verse_private.story_retention_receipts enable row level security;
revoke all on fv_first_verse_private.story_retention_receipts from public,anon,authenticated,service_role;

create table fv_first_verse_private.open_days (
  user_id uuid not null references auth.users(id) on delete cascade,
  day_utc date not null,
  opened_at timestamptz not null default statement_timestamp(),
  primary key(user_id,day_utc)
);
create table fv_first_verse_private.verified_sessions (
  provider_session_id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check(role in ('host','watch','cohost')),
  started_at timestamptz not null,
  ended_at timestamptz not null,
  connected_seconds integer not null check(connected_seconds>=0),
  received_comments integer not null default 0 check(received_comments>=0),
  eligible_likes integer not null default 0 check(eligible_likes>=0),
  check(ended_at>=started_at and connected_seconds<=extract(epoch from ended_at-started_at)),
  primary key(provider_session_id,user_id,role)
);
alter table fv_first_verse_private.open_days enable row level security;
alter table fv_first_verse_private.verified_sessions enable row level security;
revoke all on all tables in schema fv_first_verse_private from public, anon, authenticated, service_role;
-- Evidence writer must authenticate provider events, dedupe comment/tap event IDs,
-- and attest actual connected intervals. No browser/mobile client writes.
grant select,insert on fv_first_verse_private.verified_sessions to service_role;

create or replace function public.record_daily_open()
returns void language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); today date:=(statement_timestamp() at time zone 'UTC')::date;
begin
  if actor is null then raise insufficient_privilege; end if;
  insert into public.daily_open_streaks as s values(actor,today,1,1)
  on conflict(user_id) do update set
    run=case when s.last_day=today-1 then s.run+1 else 1 end,
    best=greatest(s.best,case when s.last_day=today-1 then s.run+1 else 1 end),
    last_day=today
  where s.last_day<today;
  if exists(select 1 from public.beta_program_members m where m.user_id=actor and m.status<>'revoked')
     and exists(select 1 from public.policy_acceptances p where p.user_id=actor and p.policy_version='2026-10' and p.decision='accepted')
     and not exists(select 1 from public.account_roles r where r.user_id=actor and r.role in ('owner','admin')) then
    insert into fv_first_verse_private.open_days(user_id,day_utc) values(actor,today)
    on conflict do nothing;
  end if;
end $$;

create or replace function public.get_first_verse_activity_status_v2()
returns table(mission_version integer,enrolled boolean,member_status text,completed_required integer,
required_total integer,completed_optional integer,badge_unlocked boolean,badge_unlocked_at timestamptz,
completed_missions text[],previous_badge boolean)
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); membership public.beta_program_members%rowtype;
  since_at timestamptz; done text[]:=array[]::text[]; award_at timestamptz; prior boolean:=false;
begin
  if actor is null then raise insufficient_privilege; end if;
  select * into membership from public.beta_program_members m where m.user_id=actor for update;
  if not found or membership.status='revoked'
     or not exists(select 1 from public.policy_acceptances p where p.user_id=actor and p.policy_version='2026-10' and p.decision='accepted')
     or exists(select 1 from public.account_roles r where r.user_id=actor and r.role in ('owner','admin')) then
    return query select 2,false,null::text,0,5,0,false,null::timestamptz,array[]::text[],false;
    return;
  end if;
  since_at:=membership.joined_at;
  if exists(select 1 from fv_first_verse_private.verified_sessions s where s.user_id=actor and s.role='host' and s.started_at>=since_at and s.ended_at<=statement_timestamp() and s.connected_seconds>=600 and s.received_comments>=1) then done:=array_append(done,'host_10_comment'); end if;
  -- The wire key is retained for existing clients; likes are optional.
  if exists(select 1 from fv_first_verse_private.verified_sessions s where s.user_id=actor and s.role='watch' and s.started_at>=since_at and s.ended_at<=statement_timestamp() and s.connected_seconds>=300) then done:=array_append(done,'watch_5_likes_10'); end if;
  if exists(select 1 from fv_first_verse_private.story_retention_receipts s
    where s.actor=membership.user_id and s.published_at>=since_at) then done:=array_append(done,'story_12h'); end if;
  if exists(select 1 from fv_first_verse_private.verified_sessions s where s.user_id=actor and s.started_at>=since_at and s.ended_at<=statement_timestamp() and ((s.role='cohost' and s.connected_seconds>=600) or (s.role='host' and s.connected_seconds>=1800))) then done:=array_append(done,'cohost_10_or_host_30'); end if;
  if (select count(*) from fv_first_verse_private.open_days d where d.user_id=actor and d.opened_at>=since_at)>=5 then done:=array_append(done,'open_5_days'); end if;
  award_at:=membership.badge_unlocked_at;
  prior:=membership.status='earned' and award_at is not null;
  if cardinality(done)=5 and not prior then
    update public.beta_program_members m set status='earned',badge_unlocked_at=coalesce(m.badge_unlocked_at,statement_timestamp())
    where m.user_id=actor returning m.badge_unlocked_at into award_at;
    membership.status:='earned';
  end if;
  return query select 2,true,membership.status,cardinality(done),5,0,
    (membership.status='earned' and award_at is not null),award_at,done,(prior and cardinality(done)<5);
end $$;
revoke all on function public.get_first_verse_activity_status_v2() from public,anon,authenticated;
grant execute on function public.get_first_verse_activity_status_v2() to authenticated;
-- Legacy clients may read historical status, but may no longer award via obsolete keys.
create or replace function public.record_beta_test_mission(p_mission_key text)
returns table(accepted boolean,completed_required integer,required_total integer,badge_unlocked boolean)
language sql security invoker set search_path='' as $$
  select false,s.completed_required,s.required_total,s.badge_unlocked from public.get_first_verse_activity_status_v2() s
$$;
commit;
