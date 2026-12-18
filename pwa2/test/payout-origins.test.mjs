import test from 'node:test'
import assert from 'node:assert/strict'
import {payoutOrigin, validPayoutReturn} from '../backend/payout-origins.mjs'
import {managedLinkPayload} from '../backend/stripe-us-payout-v2-managed.mjs'

test('each Settings origin has its own fixed Stripe return address', () => {
  for (const [site, path] of [['https://fameverse.app','/settings'],['https://fameverse-pwa.vercel.app','/']]) {
    const {returnUrl} = payoutOrigin(site)
    assert.equal(returnUrl, site + path)
    const link = managedLinkPayload('acct_Fixture',returnUrl).use_case.account_onboarding
    assert.equal(link.return_url, returnUrl)
    assert.equal(link.refresh_url, returnUrl)
  }
  assert.equal(payoutOrigin(null).site,'https://fameverse-pwa.vercel.app')
})
test('untrusted sites and open redirects are rejected', () => {
  for (const url of ['null','','http://fameverse.app','https://fameverse.app.evil.test','https://fameverse.app@evil.test','https://fameverse.app:8080','https://fameverse.app/settings?next=https://evil.test']) {
    assert.equal(payoutOrigin(url),null)
    assert.equal(validPayoutReturn(url),false)
    assert.throws(()=>managedLinkPayload('acct_Fixture',url))
  }
})
