-- Build 48 staging candidate. This migration records optional system-alert
-- consent only. It does not send notifications or affect mandatory Inbox notices.
create table public.system_alert_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  opted_in boolean not null default false
);

alter table public.system_alert_preferences enable row level security;
revoke all on public.system_alert_preferences from public, anon, authenticated;
grant select, insert, update on public.system_alert_preferences to authenticated;

create policy "Accounts read own system alert preference"
on public.system_alert_preferences for select to authenticated
using ((select auth.uid()) = user_id);

create policy "Accounts create own system alert preference"
on public.system_alert_preferences for insert to authenticated
with check ((select auth.uid()) = user_id);

create policy "Accounts update own system alert preference"
on public.system_alert_preferences for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);
