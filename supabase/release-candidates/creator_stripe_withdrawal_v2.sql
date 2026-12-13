-- Staged, NOT applied. Standard creator withdrawal request queue.
-- This creates no transfer or payout and starts disabled.
begin;
create table fv_stripe_payout.creator_release_v2(
  singleton boolean primary key default true check(singleton),
  requests_enabled boolean not null default false,
  platform_covers_fees boolean not null default false
);
insert into fv_stripe_payout.creator_release_v2(singleton) values(true);
create table fv_stripe_payout.creator_destinations_v2(
  user_id uuid primary key references auth.users(id) on delete cascade,
  connected_account text unique not null check(connected_account~'^acct_[A-Za-z0-9]+$'),
  bank_ready boolean not null default false,
  verified_at timestamptz
);
create table fv_stripe_payout.creator_request_keys_v2(
  user_id uuid not null references auth.users(id) on delete cascade,
  request_key uuid not null,
  payout_id uuid unique not null references public.creator_payout_requests(id),
  primary key(user_id,request_key)
);
alter table fv_stripe_payout.creator_release_v2 enable row level security;
alter table fv_stripe_payout.creator_destinations_v2 enable row level security;
alter table fv_stripe_payout.creator_request_keys_v2 enable row level security;
revoke all on fv_stripe_payout.creator_release_v2,fv_stripe_payout.creator_destinations_v2,fv_stripe_payout.creator_request_keys_v2 from public,anon,authenticated;
grant select,insert,update on fv_stripe_payout.creator_destinations_v2 to service_role;
-- Only an approved deployment migration may change the release/fee policy.
revoke all on fv_stripe_payout.creator_release_v2 from service_role;

create function public.get_creator_stripe_withdrawal_gate_v2()
returns table(requests_enabled boolean,bank_ready boolean,platform_covers_fees boolean)
language sql stable security definer set search_path='' as $$
  select c.requests_enabled,
    exists(select 1 from fv_stripe_payout.creator_destinations_v2 d where d.user_id=auth.uid() and d.bank_ready and d.verified_at between statement_timestamp()-interval '24 hours' and statement_timestamp()),
    c.platform_covers_fees
  from fv_stripe_payout.creator_release_v2 c where auth.uid() is not null
$$;
revoke all on function public.get_creator_stripe_withdrawal_gate_v2() from public,anon,authenticated;
grant execute on function public.get_creator_stripe_withdrawal_gate_v2() to authenticated;

create function public.request_creator_stripe_payout_v2(p_amount_cents bigint,p_idempotency_key uuid)
returns table(payout_id uuid,amount_cents bigint,status text,requested_at timestamptz)
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); target text; existing public.creator_payout_requests%rowtype;
  available bigint; reserved bigint; new_id uuid;
begin
  if actor is null then raise insufficient_privilege; end if;
  if p_amount_cents is null or p_amount_cents<2500 or p_idempotency_key is null then raise exception 'Invalid withdrawal request' using errcode='22023'; end if;
  -- Serialize against the legacy payout reservation and earnings conversion.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(actor::text,2500));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('fv-earnings:'||actor::text,0));
  select r.* into existing from public.creator_payout_requests r
    join fv_stripe_payout.creator_request_keys_v2 k on k.payout_id=r.id
    where k.user_id=actor and k.request_key=p_idempotency_key;
  if found then
    if existing.amount_cents<>p_amount_cents then raise exception 'Request reference already used' using errcode='22023'; end if;
    return query select existing.id,existing.amount_cents,existing.status,existing.requested_at; return;
  end if;
  if not exists(select 1 from fv_stripe_payout.creator_release_v2 c where c.requests_enabled and c.platform_covers_fees) then raise exception 'Withdrawals not enabled' using errcode='42501'; end if;
  if not exists(select 1 from public.policy_acceptances p where p.user_id=actor and p.policy_version='2026-10' and p.decision='accepted') then raise exception 'Policy acceptance required' using errcode='42501'; end if;
  if not exists(select 1 from public.creator_verification_requests v where v.user_id=actor and v.status='verified')
    and not exists(select 1 from public.account_roles r where r.user_id=actor and r.role='owner') then raise exception 'Creator verification required' using errcode='42501'; end if;
  select d.connected_account into target from fv_stripe_payout.creator_destinations_v2 d where d.user_id=actor and d.bank_ready and d.verified_at between statement_timestamp()-interval '24 hours' and statement_timestamp() for share;
  if target is null then raise exception 'Verified bank required' using errcode='42501'; end if;
  select coalesce(sum(l.amount_cents),0) into available from public.creator_earnings_ledger l where l.creator_user_id=actor and l.state in ('available','paid','reversed') and l.source_type not in ('qa_payout_test','qa_payout_debit');
  select coalesce(sum(r.amount_cents),0) into reserved from public.creator_payout_requests r where r.creator_user_id=actor and r.status in ('pending_review','approved','processing','held') and r.is_qa=false;
  if p_amount_cents>greatest(available-reserved,0) then raise exception 'Insufficient cleared earnings' using errcode='22003'; end if;
  insert into public.creator_payout_requests(creator_user_id,amount_cents,status,payout_provider,payout_recipient,payout_environment,is_qa)
    values(actor,p_amount_cents,'pending_review','stripe_connect',target,'live',false) returning id into new_id;
  insert into fv_stripe_payout.creator_request_keys_v2(user_id,request_key,payout_id) values(actor,p_idempotency_key,new_id);
  return query select r.id,r.amount_cents,r.status,r.requested_at from public.creator_payout_requests r where r.id=new_id;
end $$;
revoke all on function public.request_creator_stripe_payout_v2(bigint,uuid) from public,anon,authenticated;
grant execute on function public.request_creator_stripe_payout_v2(bigint,uuid) to authenticated;

-- New requests cannot be settled by the old manual review RPC without a verified
-- Stripe receipt. Any rejected transaction also rolls back any ledger debit.
create function fv_stripe_payout.guard_creator_request_v2()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if not exists(select 1 from fv_stripe_payout.creator_request_keys_v2 k where k.payout_id=old.id) then return new; end if;
  if new.creator_user_id<>old.creator_user_id or new.amount_cents<>old.amount_cents or
    new.payout_recipient is distinct from old.payout_recipient or new.payout_provider is distinct from old.payout_provider or
    new.payout_environment<>old.payout_environment or new.is_qa<>old.is_qa then raise exception 'Withdrawal identity is immutable'; end if;
  if new.status='processing' and not exists(select 1 from fv_stripe_payout.receipts r where r.request_id=new.id and r.phase in ('claimed','transferred','bank_paid')) then raise exception 'Verified processing claim required'; end if;
  if new.status='paid' and not exists(select 1 from fv_stripe_payout.receipts r where r.request_id=new.id and r.phase='bank_paid' and r.transfer_id=new.provider_batch_id and r.bank_payout_id=new.provider_item_id) then raise exception 'Verified bank receipt required'; end if;
  if old.status='paid' and new.status<>'paid' then raise exception 'Paid withdrawal cannot be reopened'; end if;
  if old.status='processing' and new.status not in ('processing','paid') then raise exception 'Processing withdrawal requires reconciliation'; end if;
  return new;
end $$;
revoke all on function fv_stripe_payout.guard_creator_request_v2() from public,anon,authenticated;
create trigger guard_creator_request_v2 before update on public.creator_payout_requests
  for each row execute function fv_stripe_payout.guard_creator_request_v2();
commit;
