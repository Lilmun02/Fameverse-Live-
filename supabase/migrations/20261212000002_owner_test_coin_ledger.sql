-- The database owner provisions these two slots with the environment's verified
-- Auth UUIDs. Client roles and the command service cannot change membership.
begin;
create table public.owner_command_principals (
  slot text primary key check (slot in ('owner','admin')),
  user_id uuid not null unique references auth.users(id)
);
alter table public.owner_command_principals enable row level security;
revoke all on public.owner_command_principals from public, anon, authenticated, service_role;

-- Each row is an issuance and its permanent audit receipt. These coins live
-- outside the purchase, revenue, creator earnings and ranking ledgers.
create table public.owner_test_coin_grants (
  id uuid primary key default gen_random_uuid(),
  idempotency_key uuid not null unique,
  actor_user_id uuid not null references auth.users(id),
  recipient_user_id uuid not null references auth.users(id),
  amount integer not null check (amount between 1 and 1000000),
  reason text not null check (length(trim(reason)) between 12 and 600),
  created_at timestamptz not null default now()
);
alter table public.owner_test_coin_grants enable row level security;
revoke all on public.owner_test_coin_grants from public, anon, authenticated, service_role;
grant select on public.owner_test_coin_grants to service_role;

create function public.owner_test_coin_immutable() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'Issued grants are permanent' using errcode='42501';
end;
$$;
create trigger owner_test_coin_immutable before update or delete or truncate
on public.owner_test_coin_grants for each statement execute function public.owner_test_coin_immutable();

create function public.owner_issue_test_coins_v1(p_actor uuid, p_recipient uuid,
  p_key uuid, p_amount integer, p_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  receipt public.owner_test_coin_grants%rowtype;
  replay boolean;
begin
  if p_key is null or p_amount is null or p_amount not between 1 and 1000000
     or length(trim(coalesce(p_reason,''))) not between 12 and 600 then
    raise exception 'Invalid grant' using errcode='22023';
  end if;
  if (select count(*) from public.owner_command_principals) <> 2
     or not exists (select from public.owner_command_principals p
       join public.account_roles r using(user_id) where p.user_id=p_actor and r.role='owner')
     or not exists (select from public.owner_command_principals p
       join public.account_roles r using(user_id) where p.user_id=p_recipient and r.role='owner') then
    raise exception 'Unauthorized principal' using errcode='42501';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_key::text,0));
  select * into receipt from public.owner_test_coin_grants where idempotency_key=p_key;
  replay := found;
  if replay then
    if receipt.actor_user_id <> p_actor or receipt.recipient_user_id <> p_recipient
       or receipt.amount <> p_amount or receipt.reason <> trim(p_reason) then
      raise exception 'Command key conflict' using errcode='22023';
    end if;
  else
    insert into public.owner_test_coin_grants(idempotency_key,actor_user_id,recipient_user_id,amount,reason)
      values(p_key,p_actor,p_recipient,p_amount,trim(p_reason)) returning * into receipt;
  end if;
  return jsonb_build_object('applied',true,'recorded',true,'auditId',receipt.id,
    'operation','grant_test_coins','targetId',receipt.recipient_user_id,'actorId',receipt.actor_user_id,
    'idempotencyKey',receipt.idempotency_key,'amount',receipt.amount,'replayed',replay);
end;
$$;
revoke all on function public.owner_issue_test_coins_v1(uuid,uuid,uuid,integer,text) from public, anon, authenticated;
grant execute on function public.owner_issue_test_coins_v1(uuid,uuid,uuid,integer,text) to service_role;
do $$
begin
  if to_regprocedure('public.owner_grant_test_coins(text,integer)') is not null then
    revoke execute on function public.owner_grant_test_coins(text,integer) from public, anon, authenticated, service_role;
  end if;
end;
$$;
commit;
