-- Isolated adjunct for First Verse #187. Apply only to synthetic staging after
-- first_verse_activity_v2.sql. No webhook, badge award, payment or client route.
begin;
create table fv_first_verse_private.closed_interval_receipts (
  receipt_id text primary key,
  interval_id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('host','watch','cohost')),
  started_at timestamptz not null,
  ended_at timestamptz not null,
  comment_ids text[] not null,
  like_ids text[] not null,
  unique(interval_id,user_id,role)
);
create table fv_first_verse_private.claimed_engagement (
  kind text not null check(kind in ('comment','like')),
  event_id text not null,
  receipt_id text not null references fv_first_verse_private.closed_interval_receipts(receipt_id) on delete cascade,
  primary key(kind,event_id)
);
alter table fv_first_verse_private.closed_interval_receipts enable row level security;
alter table fv_first_verse_private.claimed_engagement enable row level security;
revoke all on fv_first_verse_private.closed_interval_receipts,
  fv_first_verse_private.claimed_engagement from public,anon,authenticated,service_role;
-- Service roles may inherit broad default table grants in hosted databases.
-- Deny every direct mutation, including UPDATE, DELETE and TRUNCATE.
revoke all on fv_first_verse_private.verified_sessions from service_role;
grant select on fv_first_verse_private.verified_sessions to service_role;

-- Call only from a trusted provider reconciler, after verifying both boundaries,
-- broadcast state, the app-owned role and eligible engagement ledger entries.
-- p_interval is an opaque unique continuous connection, not a call ID alone.
create function fv_first_verse_private.accept_closed_interval(
  p_receipt text,p_interval text,p_user uuid,p_role text,p_start timestamptz,p_end timestamptz,
  p_comments text[],p_likes text[]
) returns boolean language plpgsql security definer set search_path='' as $$
declare
  saved fv_first_verse_private.closed_interval_receipts%rowtype;
  comments text[];
  likes text[];
  inserted integer;
begin
  if p_receipt is null or p_receipt !~ '^[A-Za-z0-9_./:-]{1,180}$'
     or p_interval is null or p_interval !~ '^[A-Za-z0-9_./:-]{1,180}$'
     or p_user is null or p_role is null or p_role not in ('host','watch','cohost')
     or p_start is null or p_end is null or not isfinite(p_start) or not isfinite(p_end)
     or p_end<=p_start or p_end>statement_timestamp()
     or extract(epoch from p_end-p_start)>2147483647
     or p_comments is null or p_likes is null
     or cardinality(p_comments)>100 or cardinality(p_likes)>100
     or (p_role<>'host' and cardinality(p_comments)<>0)
     or (p_role<>'watch' and cardinality(p_likes)<>0) then
    raise exception 'Invalid closed interval evidence' using errcode='22023';
  end if;
  if exists(select 1 from unnest(p_comments||p_likes) e(id)
            where id is null or id !~ '^[A-Za-z0-9_./:-]{1,180}$') then
    raise exception 'Malformed engagement evidence' using errcode='22023';
  end if;
  comments:=array(select distinct id from unnest(p_comments) e(id) order by id);
  likes:=array(select distinct id from unnest(p_likes) e(id) order by id);
  if cardinality(comments)<>cardinality(p_comments) or cardinality(likes)<>cardinality(p_likes) then
    raise exception 'Repeated engagement evidence' using errcode='22023';
  end if;

  insert into fv_first_verse_private.closed_interval_receipts
    values(p_receipt,p_interval,p_user,p_role,p_start,p_end,comments,likes)
    on conflict(receipt_id) do nothing;
  get diagnostics inserted = row_count;
  if inserted=0 then
    select * into strict saved from fv_first_verse_private.closed_interval_receipts where receipt_id=p_receipt;
    if row(saved.interval_id,saved.user_id,saved.role,saved.started_at,saved.ended_at,saved.comment_ids,saved.like_ids)
       is distinct from row(p_interval,p_user,p_role,p_start,p_end,comments,likes) then
      raise exception 'Conflicting closed interval receipt' using errcode='23505';
    end if;
    return false;
  end if;
  insert into fv_first_verse_private.claimed_engagement
    select 'comment', id, p_receipt from unnest(comments) e(id)
    union all select 'like', id, p_receipt from unnest(likes) e(id);
  insert into fv_first_verse_private.verified_sessions
    values(p_interval,p_user,p_role,p_start,p_end,
      floor(extract(epoch from p_end-p_start))::int,cardinality(comments),cardinality(likes));
  return true;
end $$;
revoke all on function fv_first_verse_private.accept_closed_interval(text,text,uuid,text,timestamptz,timestamptz,text[],text[])
  from public,anon,authenticated;
grant execute on function fv_first_verse_private.accept_closed_interval(text,text,uuid,text,timestamptz,timestamptz,text[],text[])
  to service_role;
commit;
