import test from 'node:test';
import assert from 'node:assert/strict';
import {managedAccountPayload,managedLinkPayload} from './stripe-us-payout-v2-managed.mjs';
const actor='00000000-0000-4000-8000-000000000001';
test('v2 managed risk and recipient transfers only',()=>{const a=managedAccountPayload(actor,'creator@example.com');assert.equal(a.type,undefined);assert.equal(a.defaults.responsibilities.losses_collector,'stripe');assert.equal(a.configuration.recipient.capabilities.stripe_balance.stripe_transfers.requested,true);assert.deepEqual(a.configuration.merchant,{});});
test('current account link format and safe redirect',()=>{const b=managedLinkPayload('acct_fixture','https://fameverse-pwa.vercel.app/');assert.equal(b.use_case.account_onboarding.configurations,undefined);assert.throws(()=>managedLinkPayload('acct_fixture','https://example.com/'));});
test('verified email required',()=>assert.throws(()=>managedAccountPayload(actor,'')));
