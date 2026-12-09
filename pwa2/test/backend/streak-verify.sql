-- Use synthetic identities only. No Supabase project credentials required.
insert into fv_streak_private.owner_exception(user_id) values('00000000-0000-0000-0000-000000000001');
do $$ begin
  if has_function_privilege('anon','public.record_daily_open_v2()','execute') then raise exception 'anon write access'; end if;
  if has_function_privilege('anon','public.get_profile_open_streak_v2(uuid)','execute') then raise exception 'anon read access'; end if;
  if has_schema_privilege('authenticated','fv_streak_private','usage') then raise exception 'private schema exposed'; end if;
  if has_table_privilege('authenticated','fv_streak_private.owner_exception','insert') then raise exception 'owner exemption writable'; end if;
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $$ declare r record; begin
  select * into r from public.get_profile_open_streak_v2('00000000-0000-0000-0000-000000000001');
  if r.current_days<>107 or r.best_days<>107 then raise exception 'owner age incorrect'; end if;
  perform public.record_daily_open_v2();
  perform public.record_daily_open_v2();
  select * into r from public.get_profile_open_streak_v2('00000000-0000-0000-0000-000000000002');
  if r.current_days<>4 or r.best_days<>8 then raise exception 'legacy preservation or duplicate open failed'; end if;
end $$;
reset role;
update fv_streak_private.rolling_open set started_at=now()-interval '4 days 1 hour',last_open_at=now()-interval '23 hours' where user_id='00000000-0000-0000-0000-000000000002';
set role authenticated;
do $$ declare r record; begin
  perform public.record_daily_open_v2();
  select * into r from public.get_profile_open_streak_v2('00000000-0000-0000-0000-000000000002');
  if r.current_days<>5 or r.best_days<>8 then raise exception 'rolling advancement failed'; end if;
end $$;
reset role;
update fv_streak_private.rolling_open set last_open_at=now()-interval '25 hours' where user_id='00000000-0000-0000-0000-000000000002';
set role authenticated;
do $$ declare r record; begin
  select * into r from public.get_profile_open_streak_v2('00000000-0000-0000-0000-000000000002');
  if r.current_days<>0 or r.best_days<>8 then raise exception 'expiration failed'; end if;
  perform public.record_daily_open_v2();
  select * into r from public.get_profile_open_streak_v2('00000000-0000-0000-0000-000000000002');
  if r.current_days<>1 or r.best_days<>8 then raise exception 'reset or best preservation failed'; end if;
  perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
  perform public.record_daily_open_v2();
  select * into r from public.get_profile_open_streak_v2('00000000-0000-0000-0000-000000000003');
  if r.current_days<>1 or r.best_days<>1 then raise exception 'new user failed'; end if;
  perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
  perform public.record_daily_open_v2();
  select * into r from public.get_profile_open_streak_v2('00000000-0000-0000-0000-000000000001');
  if r.current_days<>107 or r.best_days<>107 then raise exception 'owner exemption failed'; end if;
end $$;
reset role;
do $$ begin
  if exists(select 1 from fv_streak_private.rolling_open where user_id='00000000-0000-0000-0000-000000000001') then raise exception 'owner must not use ordinary tracker'; end if;
end $$;
