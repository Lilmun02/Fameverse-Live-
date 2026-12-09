create role anon;
create role authenticated;
create schema auth;
create table auth.users(id uuid primary key,created_at timestamptz not null);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
grant usage on schema auth to authenticated,anon;
grant execute on function auth.uid() to authenticated,anon;
create table public.daily_open_streaks(user_id uuid primary key,last_day date,run integer,best integer);
insert into auth.users values
 ('00000000-0000-0000-0000-000000000001',now()-interval '106 days'),
 ('00000000-0000-0000-0000-000000000002',now()-interval '100 days'),
 ('00000000-0000-0000-0000-000000000003',now()-interval '10 days');
insert into public.daily_open_streaks values
 ('00000000-0000-0000-0000-000000000002',(now() at time zone 'UTC')::date-1,4,8);
