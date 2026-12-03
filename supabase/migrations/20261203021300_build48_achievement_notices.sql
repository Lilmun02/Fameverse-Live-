-- Build 48 staging candidate. No backfill, account grant, or push dispatch.
-- The private Inbox receipt follows the authoritative award transaction.
begin;

create function public.fv_queue_first_verse_earned_notice()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.status <> 'earned' or new.badge_unlocked_at is null then
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if old.status = 'earned' and old.badge_unlocked_at is not null then
      return new;
    end if;
  end if;

  -- The existing launched agreement is still 2026-10. Rebind only when an
  -- approved replacement revision becomes the authoritative consent.
  if not exists (
    select 1 from public.policy_acceptances as p
    where p.user_id = new.user_id
      and p.policy_version = '2026-10'
      and p.decision = 'accepted'
  ) or exists (
    select 1 from public.account_roles as r
    where r.user_id = new.user_id and r.role in ('owner', 'admin')
  ) then
    return new;
  end if;

  insert into public.fv_system_user_notices
    (user_id, event_key, title, body, published_at)
  values
    (new.user_id, 'first-verse-earned', 'First Verse unlocked',
     'Congratulations! You earned your First Verse badge.',
     new.badge_unlocked_at)
  on conflict (user_id, event_key) do nothing;
  return new;
end
$function$;

revoke all on function public.fv_queue_first_verse_earned_notice()
  from public, anon, authenticated;

create trigger fv_first_verse_earned_notice
after insert or update of status, badge_unlocked_at
on public.beta_program_members
for each row execute function public.fv_queue_first_verse_earned_notice();

create function public.fv_queue_appreciation_awarded_notice()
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
       'Thank you for supporting Fameverse. You have been awarded the Appreciation Badge.',
       new.awarded_at)
    on conflict (user_id, event_key) do nothing;
  end if;
  return new;
end
$function$;

revoke all on function public.fv_queue_appreciation_awarded_notice()
  from public, anon, authenticated;

create trigger fv_appreciation_awarded_notice
after insert on public.profile_recognition_awards
for each row execute function public.fv_queue_appreciation_awarded_notice();

commit;
