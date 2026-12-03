-- Staged, operator-only Appreciation Badge entry point. No awards or backfills.
-- The migration owner must verify explicit owner approval and the intended
-- profile UUID before use. The reference records that decision; it does not
-- validate an approval by itself. Do not expose this function to application roles.
begin;

-- Future receipts only. Do not rewrite already delivered messages.
create or replace function public.fv_queue_appreciation_awarded_notice()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  -- The current recognition table restricts creating awards to trusted roles.
  -- This trigger never grants a badge or looks up a recipient by name.
  if new.award_code = 'appreciation' then
    insert into public.fv_system_user_notices
      (user_id, event_key, title, body, published_at)
    values
      (new.user_id, 'appreciation-awarded', 'Appreciation Badge awarded',
       'Thank you for supporting Fameverse. You have been awarded the Appreciation Badge. Complete your First Verse progression to unlock its separate badge.',
       new.awarded_at)
    on conflict (user_id, event_key) do nothing;
  end if;
  return new;
end
$function$;

create table public.fv_appreciation_award_audit (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  approval_reference text not null
    check (char_length(btrim(approval_reference)) between 1 and 120),
  operator_role text not null,
  recorded_at timestamptz not null default now()
);

alter table public.fv_appreciation_award_audit enable row level security;
revoke all on table public.fv_appreciation_award_audit
  from public, anon, authenticated, service_role;

create function public.fv_record_appreciation_award(p_user_id uuid, p_approval_reference text)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_reference text := btrim(p_approval_reference);
  v_prior_receipt uuid;
  v_awarded_at timestamptz;
begin
  if p_user_id is null or v_reference is null
      or char_length(v_reference) not between 1 and 120 then
    raise exception 'recipient and approval reference required' using errcode = '22023';
  end if;

  select n.id into v_prior_receipt
  from public.fv_system_user_notices n
  where n.user_id = p_user_id and n.event_key = 'appreciation-awarded';

  -- The profile foreign key validates the recipient; the existing unique key
  -- serializes concurrent awards. Never update an existing award or its note.
  insert into public.profile_recognition_awards (user_id, award_code)
  values (p_user_id, 'appreciation')
  on conflict (user_id, award_code) do nothing
  returning awarded_at into v_awarded_at;
  if not found then
    return false;
  end if;

  -- Require a fresh private receipt from this award. An orphaned historical
  -- receipt must not mask a disabled trigger or an idempotent insert conflict.
  if not exists (
    select 1 from public.fv_system_user_notices n
    where n.user_id = p_user_id and n.event_key = 'appreciation-awarded'
      and n.id is distinct from v_prior_receipt
      and n.published_at = v_awarded_at
  ) then
    raise exception 'appreciation receipt unavailable';
  end if;

  insert into public.fv_appreciation_award_audit (user_id, approval_reference, operator_role)
  values (p_user_id, v_reference, current_user);
  return true;
end
$function$;

revoke all on function public.fv_record_appreciation_award(uuid, text)
  from public, anon, authenticated, service_role;

-- For the previous copy, restore only the Appreciation trigger function body
-- from 20261203021300_build48_achievement_notices.sql with CREATE OR REPLACE.
-- Disable operational use with DROP FUNCTION IF EXISTS public.fv_record_appreciation_award(uuid, text);
-- Retain existing badges, notices, and the private audit ledger.
commit;
