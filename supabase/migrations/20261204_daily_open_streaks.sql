-- UTC calendar days. Never accept a client timestamp, count, or check-in target.
begin;
create table public.daily_open_streaks (
  user_id uuid primary key references auth.users(id) on delete cascade,
  last_day date not null,
  run integer not null check (run >= 1),
  best integer not null check (best >= run)
);
alter table public.daily_open_streaks enable row level security;
revoke all on public.daily_open_streaks from public, anon, authenticated;

create function public.record_daily_open() returns void
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid();
  today date := (statement_timestamp() at time zone 'UTC')::date;
begin
  if actor is null then raise insufficient_privilege; end if;
  insert into public.daily_open_streaks as s values(actor,today,1,1)
  on conflict(user_id) do update set
    run = case when s.last_day = today-1 then s.run+1 else 1 end,
    best = greatest(s.best,case when s.last_day = today-1 then s.run+1 else 1 end),
    last_day = today
  where s.last_day < today;
end $$;

-- Only aggregate counts can be read. The check-in history is never returned.
create function public.get_profile_open_streak(p_user_id uuid)
returns table(current_days integer,best_days integer)
language sql stable security definer set search_path = '' as $$
  select coalesce(case when s.last_day >= (statement_timestamp() at time zone 'UTC')::date-1
    then s.run else 0 end,0),coalesce(s.best,0)
  from (select 1) anchor left join public.daily_open_streaks s on s.user_id=p_user_id
  where auth.uid() is not null;
$$;
revoke all on function public.record_daily_open(), public.get_profile_open_streak(uuid) from public, anon;
grant execute on function public.record_daily_open(), public.get_profile_open_streak(uuid) to authenticated;
commit;
