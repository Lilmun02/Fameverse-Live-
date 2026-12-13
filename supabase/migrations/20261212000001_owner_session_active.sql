-- No writes. Each caller can check only their own current Auth session.
begin;
create or replace function public.owner_session_active_v1(p_recent_password boolean)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from auth.sessions s
    join public.account_roles r on r.user_id = s.user_id and r.role = 'owner'
    where s.user_id = auth.uid()
      and s.id::text = auth.jwt()->>'session_id'
      and (s.not_after is null or s.not_after > now())
      and exists (
        select 1 from jsonb_array_elements(auth.jwt()->'amr') m
        where m->>'method' = 'password'
          and (p_recent_password is false or
            to_timestamp((m->>'timestamp')::double precision)
              between now() - interval '5 minutes' and now())
      )
  );
$$;
revoke all on function public.owner_session_active_v1(boolean) from public, anon, authenticated;
grant execute on function public.owner_session_active_v1(boolean) to authenticated;
commit;
