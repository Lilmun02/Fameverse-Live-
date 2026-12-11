-- Isolated companion to private-revision-store.sql. Not a production migration.
create function gift_studio_private.read_head(p_actor uuid, p_gift text default null)
returns table (revision bigint, qa_revision bigint, payload jsonb)
language plpgsql stable security definer set search_path = pg_catalog
as $$
begin
  if not exists (select 1 from gift_studio_private.ceo_seat where owner_id = p_actor) then
    raise exception 'Gift Studio access denied' using errcode = '42501';
  end if;
  return query select g.revision, g.qa_revision, r.payload
    from gift_studio_private.gift g join gift_studio_private.revision r
    on r.gift_id = g.id and r.revision = g.revision
    where p_gift is null or g.id = p_gift order by g.id;
end;
$$;
revoke all on function gift_studio_private.read_head(uuid,text) from public, anon, authenticated;
grant execute on function gift_studio_private.read_head(uuid,text) to service_role;

-- Trusted isolated worker supplies verified normalized playback metadata.
create table gift_studio_private.qa_render (
  gift_id text not null,
  revision bigint not null,
  asset jsonb not null check (jsonb_typeof(asset) = 'object'),
  primary key (gift_id, revision),
  foreign key (gift_id, revision) references gift_studio_private.revision(gift_id, revision)
);
revoke all on gift_studio_private.qa_render from public, anon, authenticated, service_role;

create function gift_studio_private.stage_qa_render(
  p_actor uuid, p_gift text, p_expected bigint, p_confirm boolean, p_asset jsonb
) returns bigint
language plpgsql security definer set search_path = pg_catalog
as $$
declare v_revision bigint;
begin
  if jsonb_typeof(p_asset) is distinct from 'object' then
    raise exception 'A verified QA render is required' using errcode = '22023';
  end if;
  v_revision := gift_studio_private.change_revision(p_actor,p_gift,p_expected,'stage_qa',null,null,p_confirm);
  insert into gift_studio_private.qa_render values (p_gift,v_revision,p_asset);
  return v_revision;
end;
$$;
revoke all on function gift_studio_private.stage_qa_render(uuid,text,bigint,boolean,jsonb) from public, anon, authenticated;
grant execute on function gift_studio_private.stage_qa_render(uuid,text,bigint,boolean,jsonb) to service_role;

-- Isolated active snapshot: schedule is evaluated using trusted database time;
-- drafts and recovered revisions cannot replace the approved bytes.
create function gift_studio_private.read_active_qa(p_actor uuid)
returns table (revision bigint, payload jsonb, render jsonb)
language plpgsql stable security definer set search_path = pg_catalog
as $$
begin
  if not exists (select 1 from gift_studio_private.ceo_seat where owner_id = p_actor) then
    raise exception 'Gift Studio access denied' using errcode = '42501';
  end if;
  return query select r.revision, r.payload, q.asset
    from gift_studio_private.gift g join gift_studio_private.revision r
    on r.gift_id = g.id and r.revision = g.qa_revision
    join gift_studio_private.qa_render q on q.gift_id = r.gift_id and q.revision = r.revision
    where r.payload->'enabled' = 'true'::jsonb and r.payload->'archived' = 'false'::jsonb
      and (r.payload->>'availableFrom' is null or (r.payload->>'availableFrom')::timestamptz <= now())
      and (r.payload->>'availableUntil' is null or (r.payload->>'availableUntil')::timestamptz > now())
    order by (r.payload->>'sortOrder')::bigint, g.id;
end;
$$;
revoke all on function gift_studio_private.read_active_qa(uuid) from public, anon, authenticated;
grant execute on function gift_studio_private.read_active_qa(uuid) to service_role;
