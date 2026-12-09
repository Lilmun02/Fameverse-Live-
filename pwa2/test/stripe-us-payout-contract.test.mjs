import test from 'node:test';
import assert from 'node:assert/strict';
import {checkUSLivePayout,transferParameters,verifyTransfer,verifiedBankState} from '../backend/stripe-us-payout-contract.mjs';
import {createStripePayoutGateway,submitApprovedWithdrawal} from '../backend/stripe-us-payout-gateway.mjs';
const id='00000000-0000-0000-0000-000000000001';
const request={id,status:'approved',payout_environment:'live',is_qa:false,payout_provider:'stripe_connect',amount_cents:2500,payout_recipient:'acct_Fixture'};
const account={id:'acct_Fixture',country:'US',details_submitted:true,payouts_enabled:true,capabilities:{transfers:'active'},settings:{payouts:{schedule:{interval:'daily'}}}};
const balance={livemode:true,available:[{currency:'usd',amount:2500}]};
const input={mode:'live',request,account,balance};
const plan=checkUSLivePayout(input);
const transfer={id:'tr_Fixture',livemode:true,amount:2500,currency:'usd',destination:account.id,reversed:false,amount_reversed:0,destination_payment:'py_Fixture',metadata:{fameverse_payout_id:id}};
const payout={id:'po_Fixture',livemode:true,automatic:true,currency:'usd',status:'paid',amount:5000};
const rows=[{source:'py_Fixture',currency:'usd',amount:2500,net:2500}];
test('live USA eligibility and automatic schedule are mandatory',()=>{
  assert.equal(plan.amount,2500);
  for(const change of [{mode:'test'},{balance:{...balance,livemode:false}},{balance:{...balance,available:[{currency:'usd',amount:6}]}},{request:{...request,is_qa:true}},{request:{...request,status:'pending_review'}},{request:{...request,amount_cents:2499}},{request:{...request,payout_recipient:'acct_Other'}},{account:{...account,country:'CA'}},{account:{...account,payouts_enabled:false}},{account:{...account,settings:{payouts:{schedule:{interval:'manual'}}}}}])assert.throws(()=>checkUSLivePayout({...input,...change}));
});
test('only a verified unreversed transfer and matching automatic bank transaction settle a withdrawal',()=>{
  assert.equal(transferParameters(plan).path,'/v1/transfers');
  assert.equal(verifyTransfer(plan,transfer).transferId,'tr_Fixture');
  assert.throws(()=>verifyTransfer(plan,{...transfer,reversed:true}));
  assert.equal(verifiedBankState(plan,transfer,payout,rows,account.id),'paid');
  assert.equal(verifiedBankState(plan,transfer,payout,[],account.id),'processing');
  assert.equal(verifiedBankState(plan,transfer,payout,rows,'acct_Other'),'processing');
  assert.equal(verifiedBankState(plan,transfer,{...payout,status:'failed'},rows,account.id),'reconciliation_required');
  assert.equal(verifiedBankState(plan,transfer,{...payout,automatic:false},rows,account.id),'processing');
});
test('gateway sends one live transfer and never creates a payout; reconciliation is read only',async()=>{
  const calls=[];
  const stripe=createStripePayoutGateway({secret:'sk_live_FixtureOnly',fetchImpl:async(url,opts)=>{
    calls.push({url,method:opts.method,headers:opts.headers});
    const obj=url.endsWith('/v1/transfers')||url.includes('/transfers/tr_')?transfer:url.includes('/payouts/po_')?payout:{data:rows,has_more:false};
    return {ok:true,json:async()=>obj};
  }});
  await stripe.submit(plan);
  assert.equal(await stripe.reconcile(plan,transfer.id,payout.id),'paid');
  assert.equal(calls.filter(x=>x.method==='POST').length,1);
  assert.equal(calls[0].headers['Idempotency-Key'],'fv-us-transfer-'+id);
  assert.ok(calls.slice(2).every(x=>x.headers['Stripe-Account']===account.id));
  assert.throws(()=>createStripePayoutGateway({secret:'sk_test_Fixture'}));
});
test('atomic claim prevents repeat submissions and uncertainty preserves reservation',async()=>{
  let claims=0,submissions=0,saved=0;
  const store={getApproved:async()=>request,claim:async()=>++claims===1,saveTransfer:async()=>{saved++;}};
  const stripe={account:async()=>account,balance:async()=>balance,submit:async()=>{submissions++;return transfer;}};
  assert.equal((await submitApprovedWithdrawal({requestId:id,store,stripe})).stage,'automatic_bank_payout_pending');
  await assert.rejects(submitApprovedWithdrawal({requestId:id,store,stripe}));
  assert.equal(submissions,1);assert.equal(saved,1);
  const uncertain=await submitApprovedWithdrawal({requestId:id,store:{...store,claim:async()=>true},stripe:{...stripe,submit:async()=>{throw Error('lost response');}}});
  assert.equal(uncertain.stage,'reconciliation_required');
});
