import test from 'node:test';
import assert from 'node:assert/strict';
import {managedAccountPayload,managedLinkPayload} from '../backend/stripe-us-payout-v2-managed.mjs';
const actor='00000000-0000-4000-8000-000000000001';
test('v2 managed risk and recipient transfers only',()=>{const a=managedAccountPayload(actor,'creator@example.com');assert.equal(a.type,undefined);assert.equal(a.defaults.responsibilities.losses_collector,'stripe');assert.equal(a.configuration.recipient.capabilities.stripe_balance.stripe_transfers.requested,true);assert.deepEqual(a.configuration.merchant,{capabilities:{card_payments:{requested:true}}});});
test('current account link format and safe redirect',()=>{const b=managedLinkPayload('acct_fixture','https://fameverse-pwa.vercel.app/');assert.equal(b.use_case.account_onboarding.configurations,undefined);assert.throws(()=>managedLinkPayload('acct_fixture','https://example.com/'));});
test('verified email required',()=>assert.throws(()=>managedAccountPayload(actor,'')));

import {createStripePayoutGateway} from '../backend/stripe-us-payout-gateway.mjs';
test('gateway uses JSON v2 account and account-link requests, validates live identity and accepts official onboarding host',async()=>{
 const calls=[];
 const stripe=createStripePayoutGateway({secret:'rk_live_FixtureOnly',fetchImpl:async(url,opts)=>{
  calls.push({url,method:opts.method,headers:opts.headers,body:JSON.parse(opts.body)});
  return {ok:true,json:async()=>url.endsWith('/accounts')?{id:'acct_fixture',livemode:true,identity:{country:'US'},metadata:{fameverse_creator_id:actor},defaults:{responsibilities:{losses_collector:'stripe'}},applied_configurations:['merchant','recipient']}:{account:'acct_fixture',livemode:true,url:'https://accounts.stripe.com/r/acct_fixture#fixture'}};
 }});
 const id=await stripe.createConnectedAccount(actor,'creator@example.com');
 assert.equal(id,'acct_fixture');
 assert.equal(await stripe.onboardingLink(id,'https://fameverse-pwa.vercel.app/'),'https://accounts.stripe.com/r/acct_fixture#fixture');
 assert.deepEqual(calls.map(c=>c.url),['https://api.stripe.com/v2/core/accounts','https://api.stripe.com/v2/core/account_links']);
 assert.ok(calls.every(c=>c.headers['Stripe-Version']==='2026-11-18.endive'&&c.headers['Content-Type']==='application/json'));
 assert.equal(calls[0].body.type,undefined);
 assert.equal(calls[0].body.configuration.merchant.capabilities.card_payments.requested,true);
 assert.equal(calls[0].body.defaults.responsibilities.losses_collector,'stripe');
 assert.equal(calls[1].body.use_case.account_onboarding.configurations,undefined);
});
