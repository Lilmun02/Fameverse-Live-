-- Build 48 candidate only. Credit verified source actions without a client
-- mission callback. Does not change eligibility, historical credit or awards.
begin;

create function public.fv_credit_verified_first_verse_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_user uuid := auth.uid();
  v_actor uuid;
  v_key text;
begin
  if tg_relid = 'public.fv_first_verse_evidence'::regclass then
    v_actor := new.user_id;
    v_key := new.mission_key;
  elsif tg_relid = 'public.creator_story_views'::regclass then
    v_actor := new.viewer_user_id;
    v_key := 'view_story';
  end if;
  if v_user is null or v_user is distinct from v_actor
     or v_key is null or v_key not in ('complete_profile', 'follow_creator', 'view_story') then
    return new;
  end if;
  if exists (
    select 1 from public.beta_test_mission_progress p
    where p.user_id = v_user and p.mission_key = v_key
  ) then
    return new;
  end if;

  -- Serialize the first credit with membership changes. This lock only runs
  -- for uncredited actions and never grants membership or a badge.
  perform 1 from public.beta_program_members m
    where m.user_id = v_user and m.status = 'active'
    for no key update;
  if not found or not exists (
    select 1 from public.policy_acceptances p
    where p.user_id = v_user and p.policy_version = '2026-10'
      and p.decision = 'accepted'
  ) or exists (
    select 1 from public.account_roles r
    where r.user_id = v_user and r.role in ('owner', 'admin')
  ) then
    return new;
  end if;

  insert into public.beta_test_mission_progress (user_id, mission_key)
  values (v_user, v_key)
  on conflict (user_id, mission_key) do nothing;
  return new;
end;
$fn$;

revoke all on function public.fv_credit_verified_first_verse_activity()
  from public, anon, authenticated, service_role;

create trigger fv_first_verse_credit_saved_activity
after insert on public.fv_first_verse_evidence
for each row execute function public.fv_credit_verified_first_verse_activity();

-- Story views are written by the existing definer RPC, which rejects
-- unavailable stories and doesn't record own-story views. Reopening an
-- existing eligible story also works if its row predates this trigger.
create trigger fv_first_verse_credit_story_activity
after insert or update of viewed_at on public.creator_story_views
for each row execute function public.fv_credit_verified_first_verse_activity();

commit;
