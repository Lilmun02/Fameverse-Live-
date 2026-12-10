-- Disposable test data only; original $25 creator pilot remains unchanged.
insert into fv_stripe_payout.owner_test(actor,destination,enabled) values('00000000-0000-0000-0000-000000000001','acct_Fixture',true);
do $$ declare a uuid:='00000000-0000-0000-0000-000000000001'; b uuid:='00000000-0000-0000-0000-000000000002'; i uuid; old_ledger bigint; old_requests bigint; begin
 select id into i from fv_stripe_payout.owner_test where actor=a;
 select count(*) into old_ledger from public.creator_earnings_ledger;
 select count(*) into old_requests from public.creator_payout_requests;
 if has_function_privilege('authenticated','public.fv_owner_test_claim(uuid,uuid)','execute') or has_function_privilege('anon','public.fv_owner_test_status(uuid)','execute') then raise exception 'Client privileges'; end if;
 if public.fv_owner_test_status(b)->>'enabled'<>'false' or public.fv_owner_test_claim(b,i) then raise exception 'Other owner allowed'; end if;
 if public.fv_owner_test_transfer(a,i,'tr_Test','py_Test') then raise exception 'Unclaimed transfer accepted'; end if;
 if not public.fv_owner_test_claim(a,i) then raise exception 'Claim failed'; end if;
 if public.fv_owner_test_claim(a,i) then raise exception 'Duplicate claim'; end if;
 if not public.fv_owner_test_transfer(a,i,'tr_Test','py_Test') then raise exception 'Transfer proof not stored'; end if;
 if public.fv_owner_test_settle(a,i,'tr_Wrong','po_Test') then raise exception 'Wrong proof accepted'; end if;
 if not public.fv_owner_test_settle(a,i,'tr_Test','po_Test') then raise exception 'Bank proof not stored'; end if;
 if public.fv_owner_test_claim(a,i) then raise exception 'Repeat payment permitted'; end if;
 if (select count(*) from public.creator_earnings_ledger)<>old_ledger or (select count(*) from public.creator_payout_requests)<>old_requests then raise exception 'Creator accounting changed'; end if;
end $$;
