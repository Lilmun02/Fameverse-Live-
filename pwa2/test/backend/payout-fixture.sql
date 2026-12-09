create role anon;
create role authenticated;
create role service_role;
create table public.profiles(id uuid primary key);
create table public.account_roles(user_id uuid references profiles(id),role text);
create table public.creator_earnings_ledger(creator_user_id uuid references profiles(id),amount_cents bigint,state text,source_type text,source_key text unique,note text,available_at timestamptz);
create table public.creator_payout_requests(
 id uuid primary key default gen_random_uuid(),creator_user_id uuid references profiles(id),amount_cents bigint,status text,
 payout_provider text,payout_recipient text,payout_environment text,is_qa boolean,provider_status text,
 provider_batch_id text,provider_item_id text,provider_status_updated_at timestamptz,external_reference text,paid_at timestamptz
);
insert into profiles values('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002');
insert into account_roles values('00000000-0000-0000-0000-000000000001','owner'),('00000000-0000-0000-0000-000000000002','owner');
insert into creator_earnings_ledger values('00000000-0000-0000-0000-000000000001',2500,'available','gift','genuine-fixture',null,now()),('00000000-0000-0000-0000-000000000002',2500,'available','qa_payout_test','qa-fixture',null,now());
