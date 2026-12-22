import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHighlights} from '../src/recovered/highlight-data.mjs';
import {walletSummary} from '../src/recovered/walletSummary.js';
import {validateProfileAvatar} from '../src/recovered/profileAvatars.js';

test('wallet uses verified exact balances and does not invent purchase totals',()=>{
  assert.deepEqual(walletSummary({total_balance:15,cash_backed_coins:10,promo_coins:5},{withdrawable_cents:2500},[]),{total:15,purchased:10,cash:10,promo:5,earnings:2500});
  assert.equal(walletSummary({total_balance:15,cash_backed_coins:10,promo_coins:5},null,[{}]).purchased,null);
  assert.throws(()=>walletSummary({total_balance:14,cash_backed_coins:10,promo_coins:5},null,[]));
});
test('highlight writes reject other owners and expired Stories before storage access',async()=>{
  const data=createHighlights({},async()=>{},null,'me');
  await assert.rejects(data.save({mine:true,owner:'other',path:'other/a.jpg',expires:new Date(Date.now()+60000).toISOString()}),/active Story/);
  await assert.rejects(data.save({mine:true,owner:'me',path:'me/a.jpg',expires:new Date(Date.now()-60000).toISOString()}),/active Story/);
  await assert.rejects(data.remove({owner_user_id:'other',media_path:'other/a.jpg'}),/Not your highlight/);
});
test('avatar uploader rejects unsupported files and oversized uploads',()=>{
  assert.equal(validateProfileAvatar({type:'image/png',size:100}).ok,true);
  assert.equal(validateProfileAvatar({type:'image/svg+xml',size:100}).ok,false);
  assert.equal(validateProfileAvatar({type:'image/jpeg',size:6*1024*1024}).ok,false);
});
test('profile restores user controls without Friends or inline Edit Profile',()=>{
  const src=readFileSync(new URL('../src/native-profile.jsx',import.meta.url),'utf8').split('export function NativeProfile')[1];
  assert.match(src,/aria-label="Edit PFP"/);
  assert.equal(src.split("photoInput.current?.click()").length-1,1);
  assert.doesNotMatch(src,/fv-profile-tools/);
  assert.match(src,/<ProfileStreak/);
  assert.match(src,/<ProfileMedia/);
  assert.doesNotMatch(src,/'Friends'|<EditProfile/);
});
test('Studio own profile uses the pencil, private counters and existing routes',()=>{
  const src=readFileSync(new URL('../src/native-profile.jsx',import.meta.url),'utf8');
  assert.doesNotMatch(src,/native-banner|fv-profile-tools/);
  assert.match(src,/own&&connectionsOpen&&<PrivateConnections/);
  assert.match(src,/onClick=\{onStream\}>Stream/);
  assert.match(src,/onClick=\{onInbox\}>Inbox/);
  assert.match(src,/<ProfileMedia tiles/);
});
