-- Candidate only: never apply to production without owner authorization.
begin;
create schema fv_stripe_payout;
revoke all on schema fv_stripe_payout from public,anon,authenticated;
create table fv_stripe_payout.pilot (
  singleton boolean primary key default true check(singleton),
  user_id uuid unique not null references public.profiles(id),
  connected_account text unique check(connected_account ~ '^acct_[A-Za-z0-9]+$'),
  enabled boolean not null default false,
  onboarding_claimed boolean not null default false
);
create table fv_stripe_payout.receipts (
  request_id uuid primary key references public.creator_payout_requests(id),
  phase text not null check(phase in ('claimed','transferred','bank_paid')),
  transfer_id text unique check(transfer_id ~ '^tr_[A-Za-z0-9]+$'),
  destination_payment text unique check(destination_payment ~ '^(py|ch)_[A-Za-z0-9]+$'),
  bank_payout_id text check(bank_payout_id ~ '^po_[A-Za-z0-9]+$'),
  claimed_at timestamptz not null default now(),
  check ((phase='claimed' and transfer_id is null and destination_payment is null and bank_payout_id is null)
    or (phase='transferred' and transfer_id is not null and destination_payment is not null and bank_payout_id is null)
    or (phase='bank_paid' and transfer_id is not null and destination_payment is not null and bank_payout_id is not null))
);
alter table fv_stripe_payout.pilot enable row level security;
alter table fv_stripe_payout.receipts enable row level security;
revoke all on all tables in schema fv_stripe_payout from public,anon,authenticated;

-- Guard Stripe requests against legacy PayPal moderation and state changes.
-- No client may fabricate provider proof; the receipt is server-only.
create function fv_stripe_payout.guard_request() returns trigger
language plpgsql security definer set search_path='' as $$
declare proof fv_stripe_payout.receipts%rowtype;
begin
  if tg_op='DELETE' then
    if old.payout_provider='stripe_connect' then raise exception 'Stripe payout deletion forbidden'; end if;
    return old;
  end if;
  if old.payout_provider is distinct from 'stripe_connect' and new.payout_provider is distinct from 'stripe_connect' then return new; end if;
  if old.payout_provider is distinct from new.payout_provider or old.id is distinct from new.id
    or old.creator_user_id is distinct from new.creator_user_id or old.amount_cents is distinct from new.amount_cents
    or old.payout_recipient is distinct from new.payout_recipient or old.is_qa is distinct from new.is_qa
    or old.payout_environment is distinct from new.payout_environment then raise exception 'Immutable Stripe payout'; end if;
  select * into proof from fv_stripe_payout.receipts where request_id=old.id;
  if old.status='approved' and new.status='processing' and proof.phase='claimed'
    and new.provider_status='STRIPE_SUBMITTING' then return new; end if;
  if old.status='processing' and new.status='processing' and proof.phase='transferred'
    and new.provider_status='STRIPE_TRANSFERRED' and new.provider_batch_id=proof.transfer_id then return new; end if;
  if old.status='processing' and new.status='paid' and proof.phase='bank_paid'
    and new.provider_status='STRIPE_BANK_PAID' and new.provider_batch_id=proof.transfer_id
    and new.provider_item_id=proof.bank_payout_id then return new; end if;
  raise exception 'Stripe payout transition requires verified provider evidence';
end $$;
revoke all on function fv_stripe_payout.guard_request() from public,anon,authenticated;
create trigger fv_stripe_payout_guard before update or delete on public.creator_payout_requests
for each row execute function fv_stripe_payout.guard_request();

-- The Edge Function must authenticate the actor; these functions are service-only.
-- The actor must also match the immutable, explicitly enabled pilot row.
create function public.fv_us_payout_reserve(p_actor uuid,p_amount bigint)
returns uuid language plpgsql security definer set search_path='' as $$
declare target text; available bigint; reserved bigint; request_id uuid;
begin
  if p_amount is null or p_amount<>2500 then raise exception 'Pilot withdrawal must be $25'; end if;
  select connected_account into target from fv_stripe_payout.pilot
    where user_id=p_actor and enabled;
  if target is null or not exists(select 1 from public.account_roles where user_id=p_actor and role='owner')
    then raise exception 'Owner pilot not enabled'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_actor::text,2500));
  if exists(select 1 from public.creator_payout_requests where creator_user_id=p_actor and payout_provider='stripe_connect')
    then raise exception 'Single pilot withdrawal already created'; end if;
  select coalesce(sum(amount_cents),0) into available from public.creator_earnings_ledger
    where creator_user_id=p_actor and state in ('available','paid','reversed')
    and source_type not in ('qa_payout_test','qa_payout_debit');
  select coalesce(sum(amount_cents),0) into reserved from public.creator_payout_requests
    where creator_user_id=p_actor and status in ('pending_review','approved','processing','held') and is_qa=false;
  if p_amount>greatest(available-reserved,0) then raise exception 'Insufficient genuine cleared earnings'; end if;
  insert into public.creator_payout_requests(creator_user_id,amount_cents,status,payout_provider,payout_recipient,payout_environment,is_qa)
    values(p_actor,p_amount,'approved','stripe_connect',target,'live',false) returning id into request_id;
  return request_id;
end $$;
create function public.fv_us_payout_claim(p_actor uuid,p_id uuid,p_amount bigint,p_destination text)
returns boolean language plpgsql security definer set search_path='' as $$
declare r public.creator_payout_requests%rowtype;
begin
  select * into r from public.creator_payout_requests where id=p_id for update;
  if not found or r.creator_user_id<>p_actor or r.status<>'approved' or r.amount_cents<>p_amount
    or r.payout_recipient<>p_destination or r.payout_provider<>'stripe_connect'
    or r.is_qa or r.payout_environment<>'live'
    or not exists(select 1 from fv_stripe_payout.pilot where user_id=p_actor and connected_account=p_destination and enabled)
    or not exists(select 1 from public.account_roles where user_id=p_actor and role='owner') then return false; end if;
  insert into fv_stripe_payout.receipts(request_id,phase) values(p_id,'claimed') on conflict do nothing;
  if not found then return false; end if;
  update public.creator_payout_requests set status='processing',provider_status='STRIPE_SUBMITTING',provider_status_updated_at=now() where id=p_id;
  return true;
end $$;
create function public.fv_us_payout_transfer(p_actor uuid,p_id uuid,p_transfer text,p_payment text)
returns void language plpgsql security definer set search_path='' as $$
declare r public.creator_payout_requests%rowtype;
begin
  select * into r from public.creator_payout_requests where id=p_id for update;
  if not found or r.creator_user_id<>p_actor or r.payout_provider<>'stripe_connect' or r.status<>'processing'
    then raise exception 'Invalid Stripe transfer record'; end if;
  update fv_stripe_payout.receipts set phase='transferred',transfer_id=p_transfer,destination_payment=p_payment
    where request_id=p_id and phase='claimed';
  if not found then raise exception 'No unconfirmed transfer claim'; end if;
  update public.creator_payout_requests set provider_status='STRIPE_TRANSFERRED',provider_batch_id=p_transfer,
    provider_status_updated_at=now(),external_reference=p_transfer where id=p_id;
end $$;
create function public.fv_us_payout_settle(p_actor uuid,p_id uuid,p_transfer text,p_bank text)
returns void language plpgsql security definer set search_path='' as $$
declare r public.creator_payout_requests%rowtype;
begin
  select * into r from public.creator_payout_requests where id=p_id for update;
  if not found or r.creator_user_id<>p_actor or r.payout_provider<>'stripe_connect' then raise exception 'Invalid Stripe request'; end if;
  if r.status='paid' and r.provider_batch_id=p_transfer and r.provider_item_id=p_bank then return; end if;
  if r.status<>'processing' then raise exception 'Stripe payout not processing'; end if;
  update fv_stripe_payout.receipts set phase='bank_paid',bank_payout_id=p_bank
    where request_id=p_id and phase='transferred' and transfer_id=p_transfer;
  if not found then raise exception 'Verified transfer required'; end if;
  insert into public.creator_earnings_ledger(creator_user_id,amount_cents,state,source_type,source_key,note,available_at)
    values(p_actor,-r.amount_cents,'paid','payout','payout:'||p_id::text,'Verified Stripe automatic bank payout',now());
  update public.creator_payout_requests set status='paid',provider_status='STRIPE_BANK_PAID',provider_item_id=p_bank,
    provider_status_updated_at=now(),paid_at=now() where id=p_id;
end $$;
revoke all on function public.fv_us_payout_reserve(uuid,bigint),public.fv_us_payout_claim(uuid,uuid,bigint,text),
  public.fv_us_payout_transfer(uuid,uuid,text,text),public.fv_us_payout_settle(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.fv_us_payout_reserve(uuid,bigint),public.fv_us_payout_claim(uuid,uuid,bigint,text),
  public.fv_us_payout_transfer(uuid,uuid,text,text),public.fv_us_payout_settle(uuid,uuid,text,text) to service_role;
-- Status exposes only the explicitly configured pilot's own request and cleared balance.
create function public.fv_us_payout_status(p_actor uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare p fv_stripe_payout.pilot%rowtype; r public.creator_payout_requests%rowtype; avail bigint; reserved bigint;
begin
  select * into p from fv_stripe_payout.pilot where user_id=p_actor and enabled;
  if not found or not exists(select 1 from public.account_roles where user_id=p_actor and role='owner') then
    return jsonb_build_object('enabled',false);
  end if;
  select coalesce(sum(amount_cents),0) into avail from public.creator_earnings_ledger
    where creator_user_id=p_actor and state in ('available','paid','reversed') and source_type not in ('qa_payout_test','qa_payout_debit');
  select coalesce(sum(amount_cents),0) into reserved from public.creator_payout_requests
    where creator_user_id=p_actor and status in ('pending_review','approved','processing','held') and is_qa=false;
  select * into r from public.creator_payout_requests where creator_user_id=p_actor and payout_provider='stripe_connect' order by id limit 1;
  return jsonb_build_object('enabled',true,'connected_account',p.connected_account,'onboarding_claimed',p.onboarding_claimed,
    'withdrawable_cents',greatest(avail-reserved,0),'request',case when r.id is null then null else to_jsonb(r) end);
end $$;
create function public.fv_us_payout_onboarding_claim(p_actor uuid)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if not exists(select 1 from public.account_roles where user_id=p_actor and role='owner') then return false; end if;
  update fv_stripe_payout.pilot set onboarding_claimed=true where user_id=p_actor and enabled and connected_account is null and not onboarding_claimed;
  return found;
end $$;
create function public.fv_us_payout_onboarding_save(p_actor uuid,p_account text)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not exists(select 1 from public.account_roles where user_id=p_actor and role='owner') then raise exception 'Owner required'; end if;
  update fv_stripe_payout.pilot set connected_account=p_account where user_id=p_actor and enabled and connected_account is null and onboarding_claimed;
  if not found then raise exception 'No onboarding claim'; end if;
end $$;
revoke all on function public.fv_us_payout_status(uuid),public.fv_us_payout_onboarding_claim(uuid),public.fv_us_payout_onboarding_save(uuid,text) from public,anon,authenticated;
grant execute on function public.fv_us_payout_status(uuid),public.fv_us_payout_onboarding_claim(uuid),public.fv_us_payout_onboarding_save(uuid,text) to service_role;
commit;
