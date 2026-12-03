-- Build 48 rehearsal candidate; do not apply to production.
-- Retains historical progress and earned badges. A mission name from a client
-- is never the evidence. New awards are held pending remaining evidence sources
-- and approval of the separate badge clock.
begin;
do $preflight$
begin
  if (
    select md5(p.prosrc) from pg_catalog.pg_proc p
    where p.oid = 'public.record_beta_test_mission(text)'::regprocedure
  ) is distinct from '5b8e1df1f1d4cff86c280f6933056b99' then
    raise exception 'Build 48 First Verse authority source drift; abort';
  end if;
end
$preflight$;

create table public.fv_first_verse_evidence (
  user_id uuid not null references auth.users(id) on delete cascade,
  mission_key text not null check (mission_key in ('complete_profile', 'follow_creator')),
  recorded_at timestamptz not null default now(),
  primary key (user_id, mission_key)
);
alter table public.fv_first_verse_evidence enable row level security;
revoke all on public.fv_first_verse_evidence from public, anon, authenticated, service_role;

create function public.fv_capture_first_verse_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_actor uuid := auth.uid();
  v_subject uuid;
  v_target uuid;
  v_mission text;
begin
  if v_actor is null then
    return null;
  end if;

  if tg_relid = 'public.profiles'::regclass and tg_op = 'UPDATE' then
    v_subject := new.id;
    v_mission := 'complete_profile';
  elsif tg_relid = 'public.follows'::regclass then
    if tg_op = 'INSERT' then
      v_subject := new.follower_id;
      v_target := new.following_id;
    elsif tg_op = 'DELETE' then
      v_subject := old.follower_id;
      v_target := old.following_id;
    end if;
    if v_subject is not distinct from v_target then
      return null;
    end if;
    v_mission := 'follow_creator';
  end if;

  if v_subject is distinct from v_actor or v_mission is null then
    return null;
  end if;

  insert into public.fv_first_verse_evidence (user_id, mission_key)
  select v_actor, v_mission
  where exists (
    select 1 from public.beta_program_members m
    where m.user_id = v_actor and m.status = 'active'
  ) and exists (
    select 1 from public.policy_acceptances p
    where p.user_id = v_actor and p.policy_version = '2026-10'
      and p.decision = 'accepted'
  ) and not exists (
    select 1 from public.account_roles r
    where r.user_id = v_actor and r.role in ('owner', 'admin')
  )
  on conflict (user_id, mission_key) do nothing;
  return null;
end;
$fn$;
revoke all on function public.fv_capture_first_verse_activity()
  from public, anon, authenticated, service_role;

create trigger fv_first_verse_profile_activity
after update of display_name, username, bio, avatar_url on public.profiles
for each row when (
  old.display_name is distinct from new.display_name or
  old.username is distinct from new.username or
  old.bio is distinct from new.bio or
  old.avatar_url is distinct from new.avatar_url
)
execute function public.fv_capture_first_verse_activity();

create trigger fv_first_verse_follow_activity
after insert or delete on public.follows
for each row execute function public.fv_capture_first_verse_activity();

CREATE OR REPLACE FUNCTION public.record_beta_test_mission(p_mission_key text)
 RETURNS TABLE(accepted boolean, completed_required integer, required_total integer, badge_unlocked boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_user uuid := auth.uid();
  v_status text;
  v_key text := lower(trim(coalesce(p_mission_key, '')));
  v_required text[] := array[
    'complete_profile',
    'browse_home',
    'browse_discover',
    'open_public_profile',
    'follow_creator',
    'join_live',
    'send_comment',
    'view_story'
  ]::text[];
  v_allowed text[] := v_required || array['send_gift', 'cohost_session']::text[];
  v_count integer := 0;
  v_badge_at timestamptz;
  v_has_proof boolean := false;
begin
  if v_user is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;

  if not (v_key = any(v_allowed)) then
    raise exception 'unknown beta mission' using errcode = '22023';
  end if;

  -- First Verse is restricted to signed-policy, non-staff accounts.
  if not exists (
    select 1 from public.policy_acceptances p
    where p.user_id = v_user and p.policy_version = '2026-10'
      and p.decision = 'accepted'
  ) or exists (
    select 1 from public.account_roles r
    where r.user_id = v_user and r.role in ('owner', 'admin')
  ) then
    return query select false, 0, cardinality(v_required), false;
    return;
  end if;

  select m.status, m.badge_unlocked_at into v_status, v_badge_at
  from public.beta_program_members m
  where m.user_id = v_user
  for update;

  if not found or v_status = 'revoked' then
    return query select false, 0, cardinality(v_required), false;
    return;
  end if;

  -- Compare with the immutable source for this account. Story views are
  -- accepted only from the existing backend table, not from this caller.
  v_has_proof := case
    when v_key in ('complete_profile', 'follow_creator') then exists (
      select 1 from public.fv_first_verse_evidence e
      where e.user_id = v_user and e.mission_key = v_key
    )
    when v_key = 'view_story' then exists (
      select 1 from public.creator_story_views v
      where v.viewer_user_id = v_user
    )
    else false
  end;

  if v_has_proof then
    insert into public.beta_test_mission_progress (user_id, mission_key)
    values (v_user, v_key)
    on conflict (user_id, mission_key) do nothing;
  end if;

  select count(*)::integer into v_count
  from public.beta_test_mission_progress p
  where p.user_id = v_user and p.mission_key = any(v_required);

  -- Do not turn unverifiable historical credit or an unapproved time-window
  -- assumption into a permanent award.
  return query select v_has_proof, v_count, cardinality(v_required),
    v_status = 'earned' and v_badge_at is not null;
end;
$function$;

commit;
