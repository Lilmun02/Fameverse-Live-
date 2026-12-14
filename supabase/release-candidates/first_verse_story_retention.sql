-- Isolated First Verse candidate. Requires the V2 private schema and the
-- existing Creator Stories V1 schema. No badge or client-facing API changes.
begin;
create table fv_first_verse_private.story_retention_receipts (
  story_id uuid primary key references public.creator_stories(id) on delete cascade,
  actor uuid not null,
  object_id uuid not null,
  object_version text not null,
  media_sha256 text not null,
  verified_at timestamptz not null
);
alter table fv_first_verse_private.story_retention_receipts enable row level security;
revoke all on fv_first_verse_private.story_retention_receipts from public,anon,authenticated,service_role;

-- Only a trusted verifier may submit this receipt after a complete successful
-- Storage API download against the current version, before Story cleanup.
-- The worker derives size and hash from bytes, never app-supplied metadata.
create function fv_first_verse_private.record_story_retention(
  p_story uuid,p_object uuid,p_version text,p_bytes bigint,p_sha256 text
) returns boolean language plpgsql security definer set search_path='' as $$
declare
  verified_at timestamptz:=statement_timestamp();
  inserted_count integer;
begin
  if p_story is null or p_object is null or p_version is null or length(p_version) not between 1 and 128
    or p_bytes is null or p_bytes not between 1 and 52428800
    or p_sha256 is null or p_sha256 !~ '^[0-9a-f]{64}$' then return false; end if;
  insert into fv_first_verse_private.story_retention_receipts
    select s.id,s.creator_user_id,o.id,o.version,p_sha256,verified_at
    from public.creator_stories s
    join storage.objects o on o.id=p_object and o.bucket_id='fameverse-stories' and o.name=s.media_path
    where s.id=p_story and s.deleted_at is null and s.expires_at>verified_at
      and s.created_at+interval '12 hours'<=verified_at
      and o.owner_id=s.creator_user_id::text
      and split_part(s.media_path,'/',1)=s.creator_user_id::text
      and o.version=p_version and o.created_at<=s.created_at and o.updated_at<=s.created_at
      and o.metadata->'size'=to_jsonb(p_bytes)
      -- Supports the current active row in both versioned and non-versioned repositories.
      and to_jsonb(o)->>'archived_at' is null
      and coalesce(to_jsonb(o)->>'is_delete_marker','false')='false'
    on conflict(story_id) do nothing;
  get diagnostics inserted_count=row_count;
  return inserted_count=1;
end $$;
revoke all on function fv_first_verse_private.record_story_retention(uuid,uuid,text,bigint,text)
  from public,anon,authenticated;
grant execute on function fv_first_verse_private.record_story_retention(uuid,uuid,text,bigint,text) to service_role;
commit;
