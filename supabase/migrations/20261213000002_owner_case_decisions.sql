begin;
create or replace function public.owner_apply_control_v1(
  p_actor_user_id uuid,
  p_idempotency_key uuid,
  p_operation text,
  p_target_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $owner_command$
declare
  v_previous public.owner_audit_events%rowtype;
  v_audit_id uuid;
  v_case_id uuid;
  v_section text;
  v_target_type text;
  v_result text;
begin
  if p_actor_user_id is null or p_idempotency_key is null or p_target_id is null then
    raise exception 'Actor, idempotency key, and target required' using errcode = '22023';
  end if;
  if (select count(*) from public.owner_command_principals) <> 2 or not exists (
    select 1 from public.account_roles r join public.owner_command_principals c using(user_id)
    where r.user_id = p_actor_user_id and r.role = 'owner'
  ) then
    raise exception 'Verified owner required' using errcode = '42501';
  end if;
  if char_length(trim(coalesce(p_reason, ''))) not between 12 and 600 then
    raise exception 'Reason must be between 12 and 600 characters' using errcode = '22023';
  end if;
  if p_operation in ('approve_badge','reject_badge') and p_actor_user_id = p_target_id then
    raise exception 'Owner cannot review own account' using errcode = '42501';
  end if;

  -- Serialize identical requests before checking the ledger; guarantees replay
  -- protection even if two browsers submit the same command concurrently.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_idempotency_key::text, 0));
  select * into v_previous from public.owner_audit_events a
  where a.idempotency_key = p_idempotency_key for update;
  if found then
    if v_previous.outcome <> 'applied' or v_previous.actor_user_id <> p_actor_user_id
       or v_previous.operation <> p_operation
       or v_previous.target_id is distinct from p_target_id
       or v_previous.reason <> trim(p_reason) then
      raise exception 'Idempotency key reused with different command' using errcode = '22023';
    end if;
    return pg_catalog.jsonb_build_object(
      'applied', true, 'recorded', true, 'replayed', true,
      'idempotencyKey', v_previous.idempotency_key, 'auditId', v_previous.id, 'operation', v_previous.operation,
      'targetId', v_previous.target_id, 'caseId', v_previous.case_id,
      'result', v_previous.result
    );
  end if;

  if p_operation in ('approve_badge', 'reject_badge') then
    -- These operations affect existing creator-verification requests ONLY.
    -- They do not create First Verse, Pioneer or imported recognition badges.
    if exists (
      select 1 from public.account_roles r
      where r.user_id = p_target_id and r.role = 'owner'
    ) then
      raise exception 'Cannot moderate another owner' using errcode = '42501';
    end if;
    v_section := 'badges';
    v_target_type := 'creator_verification_request';
    v_result := case when p_operation = 'approve_badge' then 'verified' else 'rejected' end;
    update public.creator_verification_requests
    set status = v_result, reviewed_at = now(), reviewed_by = p_actor_user_id,
        updated_at = now()
    where user_id = p_target_id and status in ('pending', 'needs_info');
    if not found then
      raise exception 'Pending creator verification request not found' using errcode = 'P0002';
    end if;
  elsif p_operation in ('review_support','resolve_support') then
    v_section := 'support';
    v_target_type := 'owner_case';
    v_case_id := p_target_id;
    v_result := case when p_operation='review_support' then 'under_review' else 'resolved' end;
    update public.owner_cases set status=v_result, updated_at=now()
      where id=p_target_id and case_type='support'
        and (status in ('open','awaiting_member') or (status='under_review' and p_operation='resolve_support'));
    if not found then
      raise exception 'Reviewable support case not found' using errcode='P0002';
    end if;
  else
    -- All other UI actions remain disabled until they have authoritative
    -- enforcement, notification, appeal, idempotency and audit contracts.
    raise exception 'Operation not activated' using errcode = '42501';
  end if;

  -- Atomic durable result: the operation commits only with a matching audit.
  insert into public.owner_audit_events(
    actor_user_id, case_id, section, operation, target_type, target_id,
    reason, outcome, result, idempotency_key
  ) values (
    p_actor_user_id, v_case_id, v_section, p_operation, v_target_type,
    p_target_id, trim(p_reason), 'applied', v_result, p_idempotency_key
  ) returning id into v_audit_id;

  return pg_catalog.jsonb_build_object(
    'applied', true, 'recorded', true, 'replayed', false,
    'idempotencyKey', p_idempotency_key, 'auditId', v_audit_id, 'operation', p_operation,
    'targetId', p_target_id, 'caseId', v_case_id, 'result', v_result
  );
end;
$owner_command$;

-- PostgREST client JWT users cannot call this directly, bypassing the
-- web's approved IP gate. Only server-side service_role may execute.
revoke all on function public.owner_apply_control_v1(uuid,uuid,text,uuid,text)
  from public, anon, authenticated;
grant execute on function public.owner_apply_control_v1(uuid,uuid,text,uuid,text)
  to service_role;

commit;
