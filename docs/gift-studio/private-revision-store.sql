-- Isolated rehearsal artifact. Not an applied migration or public catalog.
-- Only a trusted API may pass its verified caller UUID as p_actor.
begin;
create schema gift_studio_private;
revoke all on schema gift_studio_private from public, anon, authenticated;
grant usage on schema gift_studio_private to service_role;

-- No slots or real identities are provisioned by this artifact.
create table gift_studio_private.ceo_seat (
  seat smallint primary key check (seat in (1, 2)),
  owner_id uuid not null unique
);
create table gift_studio_private.gift (
  id text primary key check (id ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$'),
  revision bigint not null default 0,
  qa_revision bigint,
  created_at timestamptz not null default clock_timestamp()
);
create table gift_studio_private.revision (
  gift_id text not null references gift_studio_private.gift(id),
  revision bigint not null,
  actor uuid not null,
  operation text not null check (operation in ('save', 'stage_qa', 'rollback')),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  rollback_from bigint,
  created_at timestamptz not null default clock_timestamp(),
  primary key (gift_id, revision)
);
revoke all on all tables in schema gift_studio_private
  from public, anon, authenticated, service_role;

create function gift_studio_private.change_revision(
  p_actor uuid, p_gift text, p_expected bigint, p_action text,
  p_payload jsonb, p_restore bigint default null, p_confirm boolean default false
) returns bigint
language plpgsql security definer set search_path = pg_catalog
as $$
declare
  v_head bigint;
  v_payload jsonb;
begin
  if p_actor is null or not exists (
    select 1 from gift_studio_private.ceo_seat where owner_id = p_actor
  ) then
    raise exception 'Gift Studio access denied' using errcode = '42501';
  end if;
  if p_expected is null or p_expected < 0 or
     p_action is null or p_action not in ('save', 'stage_qa', 'rollback') then
    raise exception 'Invalid revision request' using errcode = '22023';
  end if;
  if p_action <> 'save' and p_confirm is not true then
    raise exception 'Explicit confirmation is required' using errcode = '22023';
  end if;

  if p_action = 'save' and p_expected = 0 then
    insert into gift_studio_private.gift (id) values (p_gift)
      on conflict (id) do nothing;
  end if;

  select revision into v_head
    from gift_studio_private.gift where id = p_gift for update;
  if v_head is distinct from p_expected then
    raise exception 'Gift revision changed' using errcode = '40001';
  end if;

  if p_action = 'save' then
    v_payload := p_payload;
  elsif p_action = 'stage_qa' then
    select payload into v_payload from gift_studio_private.revision
      where gift_id = p_gift and revision = v_head;
  else
    select payload into v_payload from gift_studio_private.revision
      where gift_id = p_gift and revision = p_restore;
  end if;

  if jsonb_typeof(v_payload) is distinct from 'object'
     or v_payload ->> 'id' is distinct from p_gift then
    raise exception 'Invalid gift revision data' using errcode = '22023';
  end if;

  v_head := v_head + 1;
  insert into gift_studio_private.revision
    (gift_id, revision, actor, operation, payload, rollback_from)
    values (p_gift, v_head, p_actor, p_action, v_payload,
            case when p_action = 'rollback' then p_restore end);

  -- Only a trusted caller may stage QA after byte-level validation. Rollback
  -- restores a draft; it never silently switches recipients' active playback.
  update gift_studio_private.gift
    set revision = v_head,
        qa_revision = case when p_action = 'stage_qa' then v_head else qa_revision end
    where id = p_gift;
  return v_head;
end;
$$;
revoke all on function gift_studio_private.change_revision(uuid,text,bigint,text,jsonb,bigint,boolean)
  from public, anon, authenticated;
grant execute on function gift_studio_private.change_revision(uuid,text,bigint,text,jsonb,bigint,boolean)
  to service_role;

create function gift_studio_private.read_revisions(p_actor uuid, p_gift text)
returns table (revision bigint, operation text, payload jsonb, rollback_from bigint, current_qa boolean)
language plpgsql stable security definer set search_path = pg_catalog
as $$
begin
  if p_actor is null or not exists (
    select 1 from gift_studio_private.ceo_seat where owner_id = p_actor
  ) then
    raise exception 'Gift Studio access denied' using errcode = '42501';
  end if;
  return query select r.revision, r.operation, r.payload, r.rollback_from,
      coalesce(g.qa_revision = r.revision, false)
    from gift_studio_private.revision r
    join gift_studio_private.gift g on g.id = r.gift_id
    where r.gift_id = p_gift order by r.revision desc;
end;
$$;
revoke all on function gift_studio_private.read_revisions(uuid,text) from public, anon, authenticated;
grant execute on function gift_studio_private.read_revisions(uuid,text) to service_role;
commit;
