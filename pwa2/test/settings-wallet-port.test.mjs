import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../src/native-settings.jsx',import.meta.url),'utf8');

test('Wallet uses separate balances and keeps payout mutations out of Settings',()=>{
  assert.match(source,/beta_coin_wallets/);
  assert.match(source,/get_creator_payout_summary/);
  assert.match(source,/page==='payout'&&pilot&&<USWithdrawal/);
  assert.doesNotMatch(source,/action:'(withdraw|onboard|reconcile)'/);
  assert.match(source,/Number.isSafeInteger\(balance\)/);
  assert.match(source,/Number.isSafeInteger\(cents\)/);
});
test('Legal documents stay outside personal permissions',()=>{
  assert.match(source,/page==='legal'&&<>[\s\S]*Object.values\(legalPages\)/);
  assert.doesNotMatch(source.split('function Permissions')[1].split('function useBalances')[0],/legalPages|privacy policy/i);
  assert.doesNotMatch(source,/coming soon|manage signed-in devices/i);
  assert.match(source,/scope:'local'/);
});
