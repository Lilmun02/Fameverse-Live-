-- Build 48 staging candidate only. No notices sent or production changed.
-- System producers may append once per recipient/event. Clients can only read
-- their own records. Public announcements stay on app_update_notices.
begin;

create table public.fv_system_user_notices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  event_key text not null check (event_key ~ '^[a-z0-9][a-z0-9:_-]{0,95}$'),
  title text not null check (char_length(btrim(title)) between 1 and 140),
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  published_at timestamptz not null default now(),
  constraint fv_system_notice_recipient_event unique (user_id, event_key)
);

create index fv_system_user_notices_latest
  on public.fv_system_user_notices (user_id, published_at desc, id);

alter table public.fv_system_user_notices enable row level security;
revoke all on public.fv_system_user_notices from public, anon, authenticated;
grant select on public.fv_system_user_notices to authenticated;
grant select, insert on public.fv_system_user_notices to service_role;

create policy "Read system notices for the active account"
  on public.fv_system_user_notices for select to authenticated
  using ((select auth.uid()) = user_id);

commit;
