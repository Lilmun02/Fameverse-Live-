import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {giftPack} from '../src/gift-pack.mjs';
import {verifyApprovedGifts} from '../scripts/verify-approved-gifts.mjs';
const root=new URL('../public/gifts/',import.meta.url);
test('all 24 CEO-approved original assets and eight names/prices are immutable without authorization',()=>{
  verifyApprovedGifts();
  for(const name of readdirSync(root)){
    assert.throws(()=>verifyApprovedGifts({read:file=>file===name?Buffer.from('modified'):readFileSync(new URL(file,root))}),/CEO authorization required/);
  }
  assert.throws(()=>verifyApprovedGifts({list:()=>[...readdirSync(root),'replacement.webm']}),/asset set/);
  assert.throws(()=>verifyApprovedGifts({pack:giftPack.map((g,i)=>i===0?{...g,cost:g.cost+1}:g)}),/price/);
  assert.throws(()=>verifyApprovedGifts({pack:giftPack.map((g,i)=>i===0?{...g,video:'/gifts/replacement.webm'}:g)}),/media path/);
});
