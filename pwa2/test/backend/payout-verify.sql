-- All rows are synthetic, and live Stripe is never contacted.
insert into fv_stripe_payout.pilot(user_id,connected_account,enabled) values('00000000-0000-0000-0000-000000000001','acct_Fixture',true);
do $$ begin
  if has_function_privilege('authenticated','public.fv_us_payout_reserve(uuid,bigint)','execute') then raise exception 'Client reserve privilege'; end if;
  if has_function_privilege('anon','public.fv_us_payout_settle(uuid,uuid,text,text)','execute') then raise exception 'Anonymous settlement privilege'; end if;
end $$;
select public.fv_us_payout_reserve('00000000-0000-0000-0000-000000000001',2500) as request_id \gset
select set_config('fixture.request_id', :'request_id', false);
do $$ declare r uuid:=current_setting('fixture.request_id')::uuid; a uuid:='00000000-0000-0000-0000-000000000001'; begin
  begin update public.creator_payout_requests set status='paid' where id=r;
    raise exception 'unexpected success'; exception when others then if sqlerrm='unexpected success' then raise; end if; end;
  begin perform public.fv_us_payout_reserve(a,2500);
    raise exception 'unexpected success'; exception when others then if sqlerrm='unexpected success' then raise; end if; end;
  if not public.fv_us_payout_claim(a,r,2500,'acct_Fixture') then raise exception 'Claim failed'; end if;
  if public.fv_us_payout_claim(a,r,2500,'acct_Fixture') then raise exception 'Duplicate claim'; end if;
  perform public.fv_us_payout_transfer(a,r,'tr_Fixture','py_Fixture');
  begin update public.creator_payout_requests set status='paid' where id=r;
    raise exception 'unexpected success'; exception when others then if sqlerrm='unexpected success' then raise; end if; end;
  perform public.fv_us_payout_settle(a,r,'tr_Fixture','po_Fixture');
  perform public.fv_us_payout_settle(a,r,'tr_Fixture','po_Fixture');
  if (select count(*) from public.creator_earnings_ledger where source_key='payout:'||r::text)<>1 then raise exception 'Duplicate debit'; end if;
  if (select status from public.creator_payout_requests where id=r)<>'paid' then raise exception 'Missing paid status'; end if;
end $$;

do $$ declare a uuid:='00000000-0000-0000-0000-000000000001'; b uuid:='00000000-0000-0000-0000-000000000002'; begin
  if public.fv_us_payout_status(b)->>'enabled'<>'false' then raise exception 'Nonpilot status exposed'; end if;
  if public.fv_us_payout_onboarding_claim(b) then raise exception 'Nonpilot onboarding allowed'; end if;
  if public.fv_us_payout_status(a)->>'withdrawable_cents'<>'0' then raise exception 'Incorrect post-settlement balance'; end if;
  if public.fv_us_payout_onboarding_claim(a) then raise exception 'Duplicate account creation'; end if;
end $$;
