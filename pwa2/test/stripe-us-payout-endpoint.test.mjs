import test from 'node:test';
import assert from 'node:assert/strict';
import {createPayoutHandler} from '../backend/stripe-us-payout-endpoint.mjs';
const actor='00000000-0000-0000-0000-000000000001',id='00000000-0000-0000-0000-000000000002';
const account={id:'acct_Fixture',country:'US',details_submitted:true,payouts_enabled:true,capabilities:{transfers:'active'},settings:{payouts:{schedule:{interval:'daily'}}}};
const request={id,creator_user_id:actor,status:'approved',payout_environment:'live',is_qa:false,payout_provider:'stripe_connect',payout_recipient:account.id,amount_cents:2500};
const transfer={id:'tr_Fixture',livemode:true,amount:2500,currency:'usd',destination:account.id,reversed:false,amount_reversed:0,destination_payment:'py_Fixture',metadata:{fameverse_payout_id:id}};
function fixture({enabled=true,auth=actor,amount=2500}={}){
 const calls=[];let r=null,connected=account.id;
 const rpc=async(name,p)=>{calls.push(name);assert.equal(p.p_actor,actor);if(name==='fv_us_payout_status')return {enabled,connected_account:connected,withdrawable_cents:2500,request:r};if(name==='fv_us_payout_reserve'){r={...request};return id;}if(name==='fv_us_payout_claim'){r.status='processing';return true;}if(name==='fv_us_payout_transfer'){r.provider_batch_id=transfer.id;return null;}if(name==='fv_us_payout_settle'){r.status='paid';return null;}throw Error(name);};
 const stripe={account:async()=>account,balance:async()=>({livemode:true,available:[{currency:'usd',amount}]}),submit:async()=>{calls.push('transfer');return transfer;},reconcile:async()=> 'paid',onboardingLink:async()=> 'https://connect.stripe.com/fixture'};
 const handler=createPayoutHandler({authenticate:async()=>auth,rpc,stripe,returnUrl:'https://preview.example.com/'});
 return {calls,send:body=>handler(new Request('https://fixture.example/payout',{method:'POST',body:JSON.stringify(body)}))};
}
test('owner pilot requires authentication and explicit consent; status never moves money',async()=>{
 const disabled=fixture({enabled:false});assert.equal((await disabled.send({action:'withdraw',confirm:true,amount_cents:2500})).status,403);
 const noauth=fixture({auth:null});assert.equal((await noauth.send({action:'status'})).status,401);
 const f=fixture();assert.equal((await f.send({action:'status'})).status,200);
 assert.equal((await f.send({action:'withdraw',amount_cents:2500})).status,400);
 assert.equal(f.calls.includes('transfer'),false);
});
test('insufficient platform balance cannot create reservation',async()=>{
 const f=fixture({amount:6});assert.equal((await f.send({action:'withdraw',confirm:true,amount_cents:2500})).status,409);
 assert.equal(f.calls.includes('fv_us_payout_reserve'),false);
});
test('one confirmed transfer, subsequent click cannot duplicate; bank confirmation settles',async()=>{
 const f=fixture();const result=await f.send({action:'withdraw',confirm:true,amount_cents:2500});
 assert.equal(result.status,200);assert.equal((await result.json()).stage,'automatic_bank_payout_pending');
 assert.equal((await f.send({action:'withdraw',confirm:true,amount_cents:2500})).status,409);
 assert.equal(f.calls.filter(x=>x==='transfer').length,1);
 assert.equal((await f.send({action:'reconcile',payout_id:'po_Fixture'})).status,200);
 assert.equal(f.calls.filter(x=>x==='fv_us_payout_settle').length,1);
});
