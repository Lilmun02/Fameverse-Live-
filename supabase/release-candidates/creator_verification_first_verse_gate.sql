-- Staged candidate only. Apply after verified First Verse V2, and review with
-- Codex's existing Admin Panel security contract. No production authorization.
begin;
-- Preserve the existing function contract and eligibility calculation.
create or replace function public.request_creator_verification()
returns text language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid(); v_status text; v_followers bigint; v_received bigint;
begin
  if v_user is null then raise insufficient_privilege; end if;
  if exists(select 1 from public.account_roles r where r.user_id=v_user and r.role='owner') then return 'verified'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('fv-creator-verification:'||v_user::text,0));
  select status into v_status from public.creator_verification_requests where user_id=v_user for update;
  if v_status in ('verified','pending') then return v_status; end if;
  if v_status='suspended' then raise exception 'Verification is suspended' using errcode='42501'; end if;
  if not exists(select 1 from public.get_first_verse_activity_status_v2() s where s.enrolled and s.badge_unlocked) then
    raise exception 'First Verse required' using errcode='42501';
  end if;
  select count(*)::bigint into v_followers from public.follows f where f.following_id=v_user;
  select coalesce(sum(funding.cash_backed_coins),0)::bigint into v_received
    from public.gift_events gift join public.gift_funding_breakdowns funding on funding.gift_event_id=gift.id
    where gift.recipient_user_id=v_user and gift.sender_user_id is not null
      and gift.sender_user_id<>gift.recipient_user_id and funding.cash_backed_coins>0;
  if v_followers<100 or v_received<500000 then raise exception 'Existing verification requirements not met' using errcode='22023'; end if;
  insert into public.creator_verification_requests(user_id,status,requested_at,reviewed_at,reviewed_by,public_note,updated_at)
    values(v_user,'pending',now(),null,null,null,now())
  on conflict(user_id) do update set
    status=case when creator_verification_requests.status in ('verified','suspended','pending') then creator_verification_requests.status else 'pending' end,
    requested_at=case when creator_verification_requests.status in ('verified','suspended','pending') then creator_verification_requests.requested_at else now() end,
    reviewed_at=case when creator_verification_requests.status in ('verified','suspended','pending') then creator_verification_requests.reviewed_at else null end,
    reviewed_by=case when creator_verification_requests.status in ('verified','suspended','pending') then creator_verification_requests.reviewed_by else null end,
    public_note=case when creator_verification_requests.status in ('verified','suspended','pending') then creator_verification_requests.public_note else null end,
    updated_at=now()
  returning status into v_status;
  return v_status;
end $$;
revoke all on function public.request_creator_verification() from public,anon,authenticated;
grant execute on function public.request_creator_verification() to authenticated;
create function public.get_creator_verification_gate_v2()
returns boolean language sql stable security invoker set search_path='' as $$
  select auth.uid() is not null
$$;
revoke all on function public.get_creator_verification_gate_v2() from public,anon,authenticated;
grant execute on function public.get_creator_verification_gate_v2() to authenticated;
create function public.request_creator_verification_v2()
returns text language sql security invoker set search_path='' as $$
  select public.request_creator_verification()
$$;
revoke all on function public.request_creator_verification_v2() from public,anon,authenticated;
grant execute on function public.request_creator_verification_v2() to authenticated;
commit;
