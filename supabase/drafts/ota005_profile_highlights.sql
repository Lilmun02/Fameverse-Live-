-- OTA 005 REVIEW DRAFT. Not a production migration.
-- Separate private copies allow a highlight to outlive its original Story.
-- Existing story expiry, deletion, ranking and First Verse functions are untouched.
begin;

create schema if not exists fv_profile_private;
revoke all on schema fv_profile_private from public;
grant usage on schema fv_profile_private to authenticated;

create table public.creator_profile_highlights (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  source_story_id uuid not null,
  media_type text not null check (media_type in ('photo', 'video')),
  media_path text not null unique,
  caption text not null default '' check (char_length(caption) <= 160),
  created_at timestamptz not null default now(),
  unique (owner_user_id, source_story_id),
  check (split_part(media_path, '/', 1) = owner_user_id::text),
  check (split_part(media_path, '/', 2) = 'highlights'),
  check (split_part(media_path, '/', 3) <> ''),
  check (split_part(media_path, '/', 4) = '')
);

create index creator_profile_highlights_owner_idx
  on public.creator_profile_highlights (owner_user_id, created_at desc);

alter table public.creator_profile_highlights enable row level security;
revoke all on public.creator_profile_highlights from public, anon, authenticated;
grant select, insert, delete on public.creator_profile_highlights to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fameverse-highlights', 'fameverse-highlights', false, 52428800,
  array['image/jpeg','image/png','image/webp','video/mp4','video/quicktime']);

-- Needed only to copy a signed-in user's own source Story.
create policy "Highlight source owner reads own story"
on storage.objects for select to authenticated
using (
  bucket_id = 'fameverse-stories'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
);

create policy "Highlight owner creates media"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'fameverse-highlights'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
  and (storage.foldername(name))[2] = 'highlights'
);

create policy "Highlight viewers read published media"
on storage.objects for select to authenticated
using (
  bucket_id = 'fameverse-highlights'
  and (
    (storage.foldername(name))[1] = (select auth.uid()::text)
    or exists (
      select 1 from public.creator_profile_highlights h
      where h.media_path = storage.objects.name
    )
  )
);

create policy "Highlight owner removes media"
on storage.objects for delete to authenticated
using (
  bucket_id = 'fameverse-highlights'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
);

-- Existing Story rows cannot be read directly by authenticated clients.
-- This narrowly scoped helper validates ownership, expiry and copied media.
-- It lives outside the exposed public schema and cannot mutate anything.
create function fv_profile_private.can_create_highlight(
  p_owner uuid, p_story uuid, p_path text, p_type text, p_caption text
) returns boolean language sql stable security definer
set search_path = ''
as $$
  select auth.uid() is not null
    and p_owner = auth.uid()
    and split_part(p_path, '/', 1) = auth.uid()::text
    and split_part(p_path, '/', 2) = 'highlights'
    and exists (
      select 1 from public.creator_stories s
      join storage.objects source
        on source.bucket_id = 'fameverse-stories' and source.name = s.media_path
      join storage.objects copy
        on copy.bucket_id = 'fameverse-highlights' and copy.name = p_path
      where s.id = p_story
        and s.creator_user_id = auth.uid()
        and s.deleted_at is null
        and s.expires_at > now()
        and s.media_type = p_type
        and s.caption = p_caption
        and source.metadata->>'eTag' is not null
        and source.metadata->>'eTag' = copy.metadata->>'eTag'
    );
$$;
revoke all on function fv_profile_private.can_create_highlight(uuid,uuid,text,text,text) from public;
grant execute on function fv_profile_private.can_create_highlight(uuid,uuid,text,text,text) to authenticated;

create policy "Signed in viewers read profile highlights"
on public.creator_profile_highlights for select to authenticated
using ((select auth.uid()) is not null);

create policy "Owners retain their own active stories"
on public.creator_profile_highlights for insert to authenticated
with check (fv_profile_private.can_create_highlight(
  owner_user_id, source_story_id, media_path, media_type, caption
));

create policy "Owners remove their own highlights"
on public.creator_profile_highlights for delete to authenticated
using (owner_user_id = (select auth.uid()));

commit;
