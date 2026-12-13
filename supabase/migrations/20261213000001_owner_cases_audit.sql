begin;

create table if not exists public.owner_cases (
  id uuid primary key default gen_random_uuid(),
  source_feedback_id uuid unique references public.beta_feedback(id) on delete set null,
  subject_user_id uuid references public.profiles(id) on delete set null,
  case_type text not null check (case_type in
    ('support','moderation','policy','appeal','gift_integrity','payout_review','badge_request','security','other')),
  status text not null default 'open' check (status in
    ('open','under_review','awaiting_member','resolved','closed')),
  summary text not null check (char_length(trim(summary)) between 3 and 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.owner_audit_events (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null references auth.users(id),
  case_id uuid references public.owner_cases(id) on delete set null,
  section text not null check (char_length(trim(section)) between 2 and 64),
  operation text not null check (char_length(trim(operation)) between 2 and 64),
  target_type text check (char_length(trim(target_type)) between 2 and 64),
  target_id uuid,
  reason text not null check (char_length(trim(reason)) between 12 and 600),
  outcome text not null check (outcome in ('applied','rejected','reversed')),
  result text,
  idempotency_key uuid not null unique,
  created_at timestamptz not null default now()
);

create index if not exists owner_cases_status_created_idx
  on public.owner_cases(status, created_at desc);
create index if not exists owner_cases_subject_created_idx
  on public.owner_cases(subject_user_id, created_at desc);
create index if not exists owner_audit_events_created_idx
  on public.owner_audit_events(created_at desc);
create index if not exists owner_audit_events_case_idx
  on public.owner_audit_events(case_id, created_at desc);

alter table public.owner_cases enable row level security;
alter table public.owner_audit_events enable row level security;

-- Reads pass through the website's owner and network gate.
revoke all on public.owner_cases, public.owner_audit_events from public, anon, authenticated, service_role;
grant select on public.owner_cases, public.owner_audit_events to service_role;

-- Invariant: audit records cannot be edited or deleted, including by service
-- roles. A reversal is recorded by APPENDING a new event, not changing history.
create or replace function public.owner_audit_immutable_v1()
returns trigger
language plpgsql
set search_path = ''
as $audit_lock$
begin
  raise exception 'Owner audit events are immutable' using errcode = '42501';
end;
$audit_lock$;

revoke all on function public.owner_audit_immutable_v1()
  from public, anon, authenticated;

drop trigger if exists owner_audit_immutable_before_change on public.owner_audit_events;
create trigger owner_audit_immutable_before_change
before update or delete or truncate on public.owner_audit_events
for each statement execute function public.owner_audit_immutable_v1();

-- New web support feedback gets linked to a reviewable owner case without
-- duplicating the member's private message in a public-facing summary.
-- This trigger MUST be proven in an isolated environment before production:
-- failed case creation must not silently lose support intake.
create or replace function public.owner_case_from_feedback_v1()
returns trigger
language plpgsql
security definer
set search_path = ''
as $intake$
begin
  if new.current_screen = 'web_support' then
    insert into public.owner_cases(
      source_feedback_id, subject_user_id, case_type, status, summary, created_at
    ) values (
      new.id,
      (select p.id from public.profiles p where p.id = new.user_id),
      'support',
      'open',
      'Web support: ' || left(coalesce(nullif(trim(new.category), ''), 'other'), 80),
      new.created_at
    ) on conflict (source_feedback_id) do nothing;
  end if;
  return new;
end;
$intake$;

revoke all on function public.owner_case_from_feedback_v1()
  from public, anon, authenticated;

drop trigger if exists owner_case_from_feedback_after_insert on public.beta_feedback;
create trigger owner_case_from_feedback_after_insert
after insert on public.beta_feedback
for each row execute function public.owner_case_from_feedback_v1();

-- One-time idempotent case intake backfill. Review existing support-message
-- volume and retention before ANY approval to apply this to production.
insert into public.owner_cases(
  source_feedback_id, subject_user_id, case_type, status, summary, created_at
)
select f.id, p.id, 'support', 'open',
  'Web support: ' || left(coalesce(nullif(trim(f.category), ''), 'other'), 80),
  f.created_at
from public.beta_feedback f
left join public.profiles p on p.id = f.user_id
where f.current_screen = 'web_support'
on conflict (source_feedback_id) do nothing;

-- Copy the coin receipt to the common audit log in the issuance transaction.
create function public.owner_audit_test_grant_v1() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.owner_audit_events(id,actor_user_id,section,operation,target_type,target_id,
    reason,outcome,idempotency_key,created_at)
  values(new.id,new.actor_user_id,'gifts','grant_test_coins','account',new.recipient_user_id,
    new.reason,'applied',new.idempotency_key,new.created_at);
  return new;
end;
$$;
revoke all on function public.owner_audit_test_grant_v1() from public,anon,authenticated,service_role;
create trigger owner_audit_after_grant after insert on public.owner_test_coin_grants
for each row execute function public.owner_audit_test_grant_v1();
insert into public.owner_audit_events(id,actor_user_id,section,operation,target_type,target_id,
  reason,outcome,idempotency_key,created_at)
select id,actor_user_id,'gifts','grant_test_coins','account',recipient_user_id,
  reason,'applied',idempotency_key,created_at from public.owner_test_coin_grants;
commit;
