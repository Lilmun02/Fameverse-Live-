-- First Verse: require backend evidence for newly credited follows and story views.
-- The existing mission RPC signature, other mission rules and earned awards stay intact.
begin;
do $preflight$
begin
  if (
    select md5(p.prosrc)
    from pg_catalog.pg_proc p
    where p.oid = 'public.record_beta_test_mission(text)'::regprocedure
  ) is distinct from 'c9d4d15b6c3f1c41203ab9c447da4d37' then
    raise exception 'Build 48 First Verse mission source drift; abort';
  end if;
end
$preflight$;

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
  v_unlocked boolean := false;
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

  select m.status into v_status
  from public.beta_program_members m
  where m.user_id = v_user
  for update;

  if not found or v_status = 'revoked' then
    return query select false, 0, cardinality(v_required), false;
    return;
  end if;

  -- Keep any credited mission intact. For new follow/view credit, require
  -- evidence tied to this account in the existing domain tables.
  if v_key in ('follow_creator', 'view_story')
     and not exists (
       select 1 from public.beta_test_mission_progress p
       where p.user_id = v_user and p.mission_key = v_key
     )
     and (
       (v_key = 'follow_creator' and not exists (
         select 1 from public.follows f
         where f.follower_id = v_user and f.following_id <> v_user
       )) or
       (v_key = 'view_story' and not exists (
         select 1 from public.creator_story_views v
         where v.viewer_user_id = v_user
       ))
     ) then
    select count(*)::integer into v_count
    from public.beta_test_mission_progress p
    where p.user_id = v_user and p.mission_key = any(v_required);
    return query select false, v_count, cardinality(v_required), v_status = 'earned';
    return;
  end if;

  insert into public.beta_test_mission_progress (user_id, mission_key)
  values (v_user, v_key)
  on conflict (user_id, mission_key) do nothing;

  select count(*)::integer into v_count
  from public.beta_test_mission_progress p
  where p.user_id = v_user
    and p.mission_key = any(v_required);

  if v_count >= cardinality(v_required) then
    update public.beta_program_members
    set status = 'earned',
        badge_unlocked_at = coalesce(badge_unlocked_at, now())
    where user_id = v_user
      and status <> 'revoked';
    v_unlocked := true;
  else
    v_unlocked := v_status = 'earned';
  end if;

  return query select true, v_count, cardinality(v_required), v_unlocked;
end;
$function$;

commit;
