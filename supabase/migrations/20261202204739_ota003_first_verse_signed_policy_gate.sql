-- OTA 003: require signed policy for First Verse status and mission writes.
-- Preserve enrollment, existing progress, rewards and current RPC signatures.
begin;
do $preflight$
begin
  if md5(pg_get_functiondef('public.get_beta_program_status()'::regprocedure)) <> 'a59579f9d620371ce9dffde2a8dcf3cc'
     or md5(pg_get_functiondef('public.record_beta_test_mission(text)'::regprocedure)) <> 'ed074ac72da8fb404908dd292725897f' then
    raise exception 'OTA 003 First Verse source drift; abort';
  end if;
end
$preflight$;
CREATE OR REPLACE FUNCTION public.get_beta_program_status()
 RETURNS TABLE(enrolled boolean, member_status text, completed_required integer, required_total integer, completed_optional integer, badge_unlocked boolean, badge_unlocked_at timestamp with time zone, completed_missions text[])
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_user uuid := auth.uid();
  v_status text;
  v_badge_at timestamptz;
  v_completed text[] := array[]::text[];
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
  v_optional text[] := array['send_gift', 'cohost_session']::text[];
begin
  if v_user is null then
    raise exception 'authentication required' using errcode = '42501';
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
    return query select false, null::text, 0, cardinality(v_required), 0, false, null::timestamptz, array[]::text[];
    return;
  end if;

  select m.status, m.badge_unlocked_at
    into v_status, v_badge_at
  from public.beta_program_members m
  where m.user_id = v_user;

  if not found or v_status = 'revoked' then
    return query
    select false, null::text, 0, cardinality(v_required), 0, false,
      null::timestamptz, array[]::text[];
    return;
  end if;

  select coalesce(array_agg(p.mission_key order by p.mission_key), array[]::text[])
    into v_completed
  from public.beta_test_mission_progress p
  where p.user_id = v_user;

  return query
  select
    true,
    v_status,
    (
      select count(*)::integer
      from unnest(v_required) required_key
      where required_key = any(v_completed)
    ),
    cardinality(v_required),
    (
      select count(*)::integer
      from unnest(v_optional) optional_key
      where optional_key = any(v_completed)
    ),
    v_status = 'earned' and v_badge_at is not null,
    v_badge_at,
    v_completed;
end;
$function$;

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

-- In-transaction negative regression checks. No test progress is awarded.
do $regression$
declare
  v_user uuid;
  v_s record;
  v_r record;
  v_old_sub text := current_setting('request.jwt.claim.sub', true);
  v_old_claims text := current_setting('request.jwt.claims', true);
begin
  if has_function_privilege('anon', 'public.get_beta_program_status()', 'EXECUTE')
    or has_function_privilege('anon', 'public.record_beta_test_mission(text)', 'EXECUTE')
    or not has_function_privilege('authenticated', 'public.get_beta_program_status()', 'EXECUTE')
    or not has_function_privilege('authenticated', 'public.record_beta_test_mission(text)', 'EXECUTE') then
    raise exception 'First Verse RPC permissions regressed';
  end if;
  for v_user in
    select gen_random_uuid()
    union
    select m.user_id from public.beta_program_members m
    where not exists (
      select 1 from public.policy_acceptances p
      where p.user_id = m.user_id and p.policy_version = '2026-10'
      and p.decision = 'accepted'
    ) or exists (
      select 1 from public.account_roles r where r.user_id = m.user_id
      and r.role in ('owner','admin')
    )
    union
    select r.user_id from public.account_roles r where r.role in ('owner','admin')
  loop
    perform set_config('request.jwt.claim.sub',v_user::text,true);
    perform set_config('request.jwt.claims',jsonb_build_object('sub',v_user::text,'role','authenticated')::text,true);
    if auth.uid() is distinct from v_user then
      raise exception 'First Verse test session not established';
    end if;
    select * into strict v_s from public.get_beta_program_status();
    select * into strict v_r from public.record_beta_test_mission('browse_home');
    if v_s.enrolled is distinct from false or v_s.badge_unlocked is distinct from false
       or v_s.completed_required is distinct from 0
       or v_r.accepted is distinct from false or v_r.badge_unlocked is distinct from false
       or v_r.completed_required is distinct from 0 then
      raise exception 'First Verse policy/role gate failed';
    end if;
  end loop;
  perform set_config('request.jwt.claim.sub',coalesce(v_old_sub,''),true);
  perform set_config('request.jwt.claims',coalesce(v_old_claims,''),true);
end
$regression$;
commit;
