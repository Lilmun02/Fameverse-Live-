-- Isolated candidate only; not a production migration.
-- Deploy only after review and explicit configuration of the one owner UUID.
begin;
create schema if not exists fv_streak_private;
revoke all on schema fv_streak_private from public, anon, authenticated;
create table fv_streak_private.owner_exception (
  singleton boolean primary key default true check (singleton),
  user_id uuid not null unique references auth.users(id) on delete cascade
);
create table fv_streak_private.rolling_open (
  user_id uuid primary key references auth.users(id) on delete cascade,
  started_at timestamptz not null,
  last_open_at timestamptz not null check (last_open_at >= started_at),
  best integer not null check (best >= 1)
);
alter table fv_streak_private.owner_exception enable row level security;
alter table fv_streak_private.rolling_open enable row level security;
revoke all on all tables in schema fv_streak_private from public, anon, authenticated;

create function fv_streak_private.span_count(p_start timestamptz,p_last timestamptz)
returns integer language sql immutable set search_path = '' as $$
  select 1 + greatest(0,floor(extract(epoch from (p_last-p_start))/86400)::integer)
$$;
revoke all on function fv_streak_private.span_count(timestamptz,timestamptz) from public,anon,authenticated;

create function public.record_daily_open_v2()
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  now_at timestamptz;
  prior fv_streak_private.rolling_open%rowtype;
  legacy public.daily_open_streaks%rowtype;
  anchor timestamptz;
  best_count integer;
begin
  if actor is null then raise insufficient_privilege; end if;
  if exists(select 1 from fv_streak_private.owner_exception where user_id=actor) then return; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(actor::text,0));
  now_at := pg_catalog.clock_timestamp();
  select * into prior from fv_streak_private.rolling_open where user_id=actor;
  if found then
    anchor := case when now_at-prior.last_open_at > interval '24 hours' then now_at else prior.started_at end;
    best_count := greatest(prior.best,fv_streak_private.span_count(anchor,now_at));
  else
    select * into legacy from public.daily_open_streaks where user_id=actor;
    -- Legacy calendar-day records contain no exact open timestamp. Preserve a
    -- still-active legacy run on first v2 open as a one-time migration grace.
    anchor := now_at - greatest(0,case when legacy.last_day >= (now_at at time zone 'UTC')::date-1 then coalesce(legacy.run,0)-1 else 0 end)*interval '24 hours';
    best_count := greatest(coalesce(legacy.best,0),fv_streak_private.span_count(anchor,now_at));
  end if;
  insert into fv_streak_private.rolling_open(user_id,started_at,last_open_at,best)
  values(actor,anchor,now_at,best_count)
  on conflict(user_id) do update set started_at=excluded.started_at,last_open_at=excluded.last_open_at,best=excluded.best;
end $$;

create function public.get_profile_open_streak_v2(p_user_id uuid)
returns table(current_days integer,best_days integer)
language plpgsql stable security definer set search_path = '' as $$
declare
  now_at timestamptz := statement_timestamp();
  created timestamptz;
  state fv_streak_private.rolling_open%rowtype;
  legacy public.daily_open_streaks%rowtype;
  age_count integer;
begin
  if auth.uid() is null then raise insufficient_privilege; end if;
  select u.created_at into created from auth.users u where u.id=p_user_id;
  if not found then return; end if;
  if exists(select 1 from fv_streak_private.owner_exception where user_id=p_user_id) then
    age_count := fv_streak_private.span_count(created,now_at);
    return query select age_count,age_count;
    return;
  end if;
  select * into state from fv_streak_private.rolling_open where user_id=p_user_id;
  if found then
    return query select case when now_at-state.last_open_at > interval '24 hours' then 0 else fv_streak_private.span_count(state.started_at,state.last_open_at) end,state.best;
    return;
  end if;
  select * into legacy from public.daily_open_streaks where user_id=p_user_id;
  return query select coalesce(case when legacy.last_day >= (now_at at time zone 'UTC')::date-1 then legacy.run else 0 end,0),coalesce(legacy.best,0);
end $$;

revoke all on function public.record_daily_open_v2() from public,anon,authenticated;
revoke all on function public.get_profile_open_streak_v2(uuid) from public,anon,authenticated;
grant execute on function public.record_daily_open_v2() to authenticated;
grant execute on function public.get_profile_open_streak_v2(uuid) to authenticated;
commit;
