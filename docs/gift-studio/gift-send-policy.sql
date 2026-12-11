-- Isolated integration rehearsal only. This file is not an applied migration.
-- Every argument except the resolved recipient derives from trusted backend state.
begin;

create schema gift_send_private;
revoke all on schema gift_send_private from public, anon, authenticated;
grant usage on schema gift_send_private to service_role;

create function gift_send_private.assert_can_send(
  p_sender uuid,
  p_recipient uuid,
  p_host uuid,
  p_room_live boolean,
  p_viewer_eligible boolean,
  p_active_seats uuid[],
  p_gift_visibility text,
  p_private_test_room boolean,
  p_ceo_one uuid,
  p_ceo_two uuid
) returns void
language plpgsql security invoker
set search_path = pg_catalog
as $policy$
begin
  if p_sender is null or p_recipient is null or p_host is null
     or p_room_live is not true or p_sender = p_recipient
     or p_active_seats is null
     or array_position(p_active_seats, null::uuid) is not null
     or p_host = any(p_active_seats) then
    raise exception 'Gift send not permitted' using errcode = '42501';
  end if;

  if p_sender = p_host then
    -- Solo hosts are browse-only. A shared-room host can gift an active seat.
    if not (p_recipient = any(p_active_seats)) then
      raise exception 'Gift send not permitted' using errcode = '42501';
    end if;
  elsif (not (p_sender = any(p_active_seats)) and p_viewer_eligible is not true)
        or (p_recipient <> p_host and not (p_recipient = any(p_active_seats))) then
    raise exception 'Gift send not permitted' using errcode = '42501';
  end if;

  case p_gift_visibility
    when 'public' then null;
    when 'private_test' then
      if p_private_test_room is not true
         or p_ceo_one is null or p_ceo_two is null or p_ceo_one = p_ceo_two
         or p_sender not in (p_ceo_one, p_ceo_two)
         or p_recipient not in (p_ceo_one, p_ceo_two) then
        raise exception 'Gift send not permitted' using errcode = '42501';
      end if;
    else
      raise exception 'Gift send not permitted' using errcode = '42501';
  end case;
end;
$policy$;

revoke all on function gift_send_private.assert_can_send(
  uuid,uuid,uuid,boolean,boolean,uuid[],text,boolean,uuid,uuid
) from public, anon, authenticated;
grant execute on function gift_send_private.assert_can_send(
  uuid,uuid,uuid,boolean,boolean,uuid[],text,boolean,uuid,uuid
) to service_role;
commit;
