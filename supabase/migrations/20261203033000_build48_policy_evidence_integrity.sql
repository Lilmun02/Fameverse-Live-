-- Preserve original consent evidence for retries of the same revision.
-- A different revision must have its own record. No existing rows are edited.
begin;
do $preflight$
begin
  if (
    select md5(p.prosrc)
    from pg_catalog.pg_proc p
    where p.oid = 'public.fv_policy_decision_timestamp()'::regprocedure
  ) is distinct from '3c7cfe78c6e68d508ec2842c8feef363' then
    raise exception 'Build 48 policy decision source drift; abort';
  end if;
end
$preflight$;

create or replace function public.fv_policy_decision_timestamp()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.notice_started_at := now();
  else
    if new.user_id is distinct from old.user_id
       or new.policy_version is distinct from old.policy_version then
      raise exception 'Policy acceptance identity and revision are immutable';
    end if;
    new.notice_started_at := old.notice_started_at;
    if old.decision in ('accepted', 'declined')
       and new.decision = 'unsigned' then
      raise exception 'Policy decision cannot be reset by the app';
    end if;
    if new.decision = 'accepted'
       and old.decision <> 'accepted'
       and now() >= old.notice_started_at + interval '10 days' then
      raise exception 'Policy deadline passed: contact Fameverse support Monday-Friday';
    end if;
  end if;
  if new.decision = 'unsigned' then
    new.decided_at := null;
  elsif tg_op = 'UPDATE' and new.decision = old.decision then
    new.decided_at := old.decided_at;
  else
    new.decided_at := now();
  end if;
  return new;
end;
$$;

revoke all on function public.fv_policy_decision_timestamp()
  from public, anon, authenticated;

commit;
