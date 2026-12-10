import test from 'node:test';
import assert from 'node:assert/strict';
import {ownerTestTransfer} from '../backend/owner-one-dollar-test.mjs';
import {transferParameters} from '../backend/stripe-us-payout-contract.mjs';
const actor='00000000-0000-4000-8000-000000000001',id='00000000-0000-4000-8000-000000000002';
const fixture={actor,confirmed:true,pilot:{id,actor,owner_role_verified:true,enabled:true,phase:'reserved',amount_cents:100,funding_source:'owner_treasury_test',destination:'acct_fixture'},account:{id:'acct_fixture',country:'US',details_submitted:true,payouts_enabled:true,capabilities:{transfers:'active'},settings:{payouts:{schedule:{interval:'daily'}}}},balance:{livemode:true,available:[{currency:'usd',amount:100}]}};
test('owner test is exactly one dollar and separately identified',()=>{const r=ownerTestTransfer(fixture);assert.equal(r.body.amount,'100');assert.equal(r.body['metadata[funding_source]'],'owner_treasury_test');assert.equal(r.idempotencyKey,'fv-owner-treasury-test-'+id);});
test('other accounts, consumed reservations and altered amount rejected',()=>{assert.throws(()=>ownerTestTransfer({...fixture,actor:id}));for(const patch of [{owner_role_verified:false},{enabled:false},{phase:'transferred'},{amount_cents:2500}])assert.throws(()=>ownerTestTransfer({...fixture,pilot:{...fixture.pilot,...patch}}));});
test('unconfirmed, unverified and insufficient funds rejected',()=>{assert.throws(()=>ownerTestTransfer({...fixture,confirmed:false}));assert.throws(()=>ownerTestTransfer({...fixture,account:{...fixture.account,payouts_enabled:false}}));assert.throws(()=>ownerTestTransfer({...fixture,balance:{livemode:true,available:[{currency:'usd',amount:99}]}}));assert.throws(()=>ownerTestTransfer({...fixture,balance:{...fixture.balance,livemode:false}}));});
test('ordinary payout minimum remains 25 dollars',()=>{assert.throws(()=>transferParameters({id,amount:100,destination:'acct_fixture',currency:'usd'}));assert.equal(transferParameters({id,amount:2500,destination:'acct_fixture',currency:'usd'}).body.amount,'2500');});

import {submitOwnerTest} from '../backend/owner-one-dollar-test.mjs';
test('one-time reservation prevents repeated transfer and preserves uncertain claim',async()=>{
 let phase='ready',calls=0;
 const store={status:async()=>({...fixture.pilot,phase}),claim:async()=>{if(phase!=='ready')return false;phase='reserved';return true},save:async()=>false};
 const stripe={account:async()=>fixture.account,balance:async()=>fixture.balance,submitOwnerTest:async()=>{calls++;throw Error('connection lost')}};
 const result=await submitOwnerTest({actor,confirmed:true,store,stripe});
 assert.equal(result.stage,'reconciliation_required');assert.equal(phase,'reserved');
 await assert.rejects(()=>submitOwnerTest({actor,confirmed:true,store,stripe}));assert.equal(calls,1);
});
test('verified receipt moves test to processing without touching earnings',async()=>{
 let phase='ready',saved;
 const store={status:async()=>({...fixture.pilot,phase}),claim:async()=>{phase='reserved';return true},save:async(a,i,r)=>{saved=r;phase='transferred';return true}};
 const stripe={account:async()=>fixture.account,balance:async()=>fixture.balance,submitOwnerTest:async()=>({id:'tr_test',livemode:true,amount:100,currency:'usd',destination:'acct_fixture',reversed:false,amount_reversed:0,metadata:{fameverse_owner_test_id:id,funding_source:'owner_treasury_test'},destination_payment:'py_test'})};
 const r=await submitOwnerTest({actor,confirmed:true,store,stripe});assert.equal(r.stage,'automatic_bank_payout_pending');assert.equal(saved.transferId,'tr_test');
});

import {ownerTestAction,ownerTestBankState} from '../backend/owner-one-dollar-test.mjs';
test('owner actions deny other accounts and do not accept amount changes',async()=>{
 const rpc=async()=>({...fixture.pilot,phase:'ready'});
 const stripe={account:async()=>fixture.account,balance:async()=>fixture.balance};
 assert.deepEqual(await ownerTestAction({actor:id,input:{action:'owner_test_status'},rpc,stripe}),{enabled:false});
 const status=await ownerTestAction({actor,input:{action:'owner_test_status'},rpc,stripe});
 assert.equal(status.funds_ready,true);
 await assert.rejects(()=>ownerTestAction({actor,input:{action:'owner_test_withdraw',confirm:true,amount_cents:2500},rpc,stripe}));
});
test('bank-paid result requires the matching automatic payout source',()=>{
 const p={...fixture.pilot,transfer_id:'tr_test',destination_payment:'py_test'};
 const tr={id:'tr_test',livemode:true,amount:100,currency:'usd',destination:'acct_fixture',reversed:false,amount_reversed:0,metadata:{fameverse_owner_test_id:id,funding_source:'owner_treasury_test'},destination_payment:'py_test'};
 const payout={id:'po_test',automatic:true,livemode:true,currency:'usd',status:'paid'};
 assert.equal(ownerTestBankState(p,tr,payout,[],p.destination),'processing');
 assert.equal(ownerTestBankState(p,tr,payout,[{source:'py_test',currency:'usd',amount:100}],p.destination),'paid');
 assert.equal(ownerTestBankState(p,tr,{...payout,status:'failed'},[{source:'py_test',currency:'usd',amount:100}],p.destination),'reconciliation_required');
});

test('all owner pilot actions fail closed before contacting Stripe when authorization is missing',async()=>{
 for(const patch of [{owner_role_verified:false},{owner_role_verified:undefined},{enabled:'true'},{amount_cents:2500},{funding_source:'creator_earnings'},{destination:'invalid'},{id:'invalid'}]){
   for(const action of ['owner_test_status','owner_test_withdraw','owner_test_reconcile']){
     let calls=0;
     const rpc=async()=>{calls++;return {...fixture.pilot,phase:'transferred',...patch};};
     const stripe=new Proxy({}, {get(){throw Error('Stripe must not be contacted');}});
     assert.deepEqual(await ownerTestAction({actor,input:{action,confirm:true,amount_cents:100},rpc,stripe}),{enabled:false});
     assert.equal(calls,1);
   }
 }
});
test('owner status never reports a different connected account as ready',async()=>{
 const rpc=async()=>({...fixture.pilot,phase:'ready'});
 const stripe={account:async()=>({...fixture.account,id:'acct_other'}),balance:async()=>fixture.balance};
 const status=await ownerTestAction({actor,input:{action:'owner_test_status'},rpc,stripe});
 assert.equal(status.bank_ready,false);
});
test('bank settlement is never reported paid if the durable settlement write fails',async()=>{
 const rpc=async(name)=>name==='fv_owner_test_status'?{...fixture.pilot,phase:'transferred',transfer_id:'tr_test',destination_payment:'py_test'}:false;
 const stripe={recentAutomaticPayouts:async()=>['po_test'],reconcileOwnerTest:async()=> 'paid'};
 await assert.rejects(()=>ownerTestAction({actor,input:{action:'owner_test_reconcile'},rpc,stripe}),/Settlement not saved/);
});
