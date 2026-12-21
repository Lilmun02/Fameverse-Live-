import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../src/'+p,import.meta.url),'utf8');
test('profile shortcuts open real settings routes, including policy for unsigned accounts',()=>{const p=read('native-profile.jsx'),s=read('native-settings.jsx'),c=read('community.jsx');assert.doesNotMatch(p,/onSettings\('(shop|coins)'\)/);assert.match(p,/state.accepted\?photoInput.current\?\.click\(\):onSettings\('legal'\)/);assert.match(c,/initialPage=\{settingsPage\}/);assert.match(s,/\['shop','Coin Shop'/);assert.match(s,/page==='shop'&&<CoinStore/)});
test('policy review preserves existing consent persistence, readback and support restrictions',()=>{const p=read('policy-review.jsx');assert.match(p,/from\('policy_acceptances'\).upsert/);assert.match(p,/verified.decision !== decision/);assert.match(p,/record.requires_support/);assert.match(p,/!agree/);assert.match(p,/get_my_fameverse_policy_status/);});
test('coin checkout remains Stripe-backed and policy gated',()=>{const c=read('recovered/CoinStore.jsx');assert.match(c,/policyResult.data\[0\].decision!=='accepted'/);assert.match(c,/createStripeCheckout\(pack.id\)/);assert.match(c,/checkout.stripe.com/);assert.match(read('recovered/coinStore.js'),/stripe-checkout-session/);});
test('camera preview and unauthorized build branding removed',()=>{assert.doesNotMatch(read('main.jsx'),/PWA 2.0 development/);assert.doesNotMatch(read('live-setup.jsx'),/createLocalCameraPreview|Preview camera/);assert.match(read('live-setup.jsx'),/onBroadcast\(/);});
