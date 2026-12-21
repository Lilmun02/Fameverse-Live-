import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../src/native-settings.jsx',import.meta.url),'utf8');

test('Wallet uses separate balances and keeps payout mutations out of Settings',()=>{
  assert.match(source,/beta_coin_wallets/);
  assert.match(source,/get_creator_payout_summary/);
  assert.match(source,/page==='payout'&&<USWithdrawal/);
  assert.doesNotMatch(source,/action:'(withdraw|onboard|reconcile)'/);
  assert.match(source,/Number.isSafeInteger\(balance\)/);
  assert.match(source,/Number.isSafeInteger\(cents\)/);
});
test('Legal documents stay outside personal permissions',()=>{
  assert.match(source,/page==='legal'&&<PolicyReview/);
  assert.doesNotMatch(source.split('function Permissions')[1].split('function useBalances')[0],/legalPages|privacy policy/i);
  assert.doesNotMatch(source,/coming soon|manage signed-in devices/i);
  assert.match(source,/scope:'local'/);
});

test('wallet/shop navigation stays inside Settings and returns to its actual origin',()=>{
  const profile=readFileSync(new URL('../src/native-profile.jsx',import.meta.url),'utf8');
  assert.doesNotMatch(profile,/Coin Shop|Wallet|onSettings\('(coins|shop|payout)'\)/);
  assert.match(source,/function openShop\(origin\)/);
  assert.match(source,/onRecharge=\{\(\)=>openShop\('coins'\)\}/);
  assert.match(source,/onBack=\{leaveShop\}/);
  assert.match(source,/backLabel=\{shopOrigin==='coins'\?'Wallet':'Settings'\}/);
  assert.match(source,/Check permissions<\/button>/);
  assert.match(source,/setPage\('privacy'\).*Check permissions/);
});

test('Settings never exposes the unauthorized edit profile route or identity shortcut',()=>{
  assert.doesNotMatch(source,/EditProfile|ProfileEditor|Edit profile|setPage\('edit'\)/);
  assert.match(source,/<div className="fv-settings-identity">/);
  assert.match(source,/rows.some\(row=>row\[0\]===initialPage\)/);
  const profile=readFileSync(new URL('../src/native-profile.jsx',import.meta.url),'utf8');
  assert.match(profile,/Edit PFP/);
});

test('earnings shows real reservations and owner payout uses existing server authority',()=>{
  assert.match(source,/reserved:format\(row\?\.reserved_cents\)/);
  assert.match(source,/<OwnerWithdrawal client=\{client\} user=\{user\}/);
  assert.doesNotMatch(source,/Feedback template|Support feedback/);
  const owner=readFileSync(new URL('../src/owner-withdrawal.jsx',import.meta.url),'utf8');
  assert.match(owner,/result.enabled===true/);
  assert.match(owner,/status.amount_cents===100&&status.bank_ready===true&&status.funds_ready===true/);
});
