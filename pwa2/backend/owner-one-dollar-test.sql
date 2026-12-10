-- Candidate for explicitly authorized one-time owner treasury test. No production seed.
begin;
create table fv_stripe_payout.owner_test (
 id uuid primary key default gen_random_uuid(),
 singleton boolean not null unique default true check(singleton),
 actor uuid not null unique references public.profiles(id),
 destination text not null unique check(destination ~ '^acct_[A-Za-z0-9]+$'),
 amount_cents bigint not null default 100 check(amount_cents=100),
 enabled boolean not null default false,
 phase text not null default 'ready' check(phase in ('ready','reserved','transferred','bank_paid')),
 transfer_id text unique check(transfer_id ~ '^tr_[A-Za-z0-9]+$'),
 destination_payment text unique check(destination_payment ~ '^(py|ch)_[A-Za-z0-9]+$'),
 bank_payout_id text check(bank_payout_id ~ '^po_[A-Za-z0-9]+$'),
 updated_at timestamptz not null default now(),
 check((phase in ('ready','reserved') and transfer_id is null and destination_payment is null and bank_payout_id is null) or
 (phase='transferred' and transfer_id is not null and destination_payment is not null and bank_payout_id is null) or
 (phase='bank_paid' and transfer_id is not null and destination_payment is not null and bank_payout_id is not null))
);
alter table fv_stripe_payout.owner_test enable row level security;
revoke all on fv_stripe_payout.owner_test from public,anon,authenticated;
create function public.fv_owner_test_status(p_actor uuid) returns jsonb
language sql security definer set search_path='' as $$
 select coalesce((select to_jsonb(t) || jsonb_build_object('owner_role_verified',true,'funding_source','owner_treasury_test')
 from fv_stripe_payout.owner_test t join fv_stripe_payout.pilot p on p.user_id=t.actor and p.connected_account=t.destination
 where t.actor=p_actor and t.enabled and p.enabled and exists(select 1 from public.account_roles r where r.user_id=t.actor and r.role='owner')),jsonb_build_object('enabled',false))
$$;
create function public.fv_owner_test_claim(p_actor uuid,p_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 update fv_stripe_payout.owner_test t set phase='reserved',updated_at=now()
 where t.actor=p_actor and t.id=p_id and t.enabled and t.phase='ready' and t.amount_cents=100
 and exists(select 1 from fv_stripe_payout.pilot p where p.user_id=t.actor and p.enabled and p.connected_account=t.destination)
 and exists(select 1 from public.account_roles r where r.user_id=t.actor and r.role='owner');
 return found;
end $$;
create function public.fv_owner_test_transfer(p_actor uuid,p_id uuid,p_transfer text,p_payment text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 update fv_stripe_payout.owner_test t set phase='transferred',transfer_id=p_transfer,destination_payment=p_payment,updated_at=now()
 where t.actor=p_actor and t.id=p_id and t.phase='reserved' and t.enabled
 and exists(select 1 from fv_stripe_payout.pilot p where p.user_id=t.actor and p.enabled and p.connected_account=t.destination)
 and exists(select 1 from public.account_roles r where r.user_id=t.actor and r.role='owner');
 return found;
end $$;
create function public.fv_owner_test_settle(p_actor uuid,p_id uuid,p_transfer text,p_bank text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 update fv_stripe_payout.owner_test t set phase='bank_paid',bank_payout_id=p_bank,updated_at=now()
 where t.actor=p_actor and t.id=p_id and t.phase='transferred' and t.transfer_id=p_transfer and t.enabled
 and exists(select 1 from fv_stripe_payout.pilot p where p.user_id=t.actor and p.enabled and p.connected_account=t.destination)
 and exists(select 1 from public.account_roles r where r.user_id=t.actor and r.role='owner');
 return found;
end $$;
revoke all on function public.fv_owner_test_status(uuid),public.fv_owner_test_claim(uuid,uuid),public.fv_owner_test_transfer(uuid,uuid,text,text),public.fv_owner_test_settle(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.fv_owner_test_status(uuid),public.fv_owner_test_claim(uuid,uuid),public.fv_owner_test_transfer(uuid,uuid,text,text),public.fv_owner_test_settle(uuid,uuid,text,text) to service_role;
commit;
