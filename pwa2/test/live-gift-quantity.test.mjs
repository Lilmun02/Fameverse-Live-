import test from 'node:test';
import assert from 'node:assert/strict';
import {giftQuantity,giftTotal,MAX_GIFT_QUANTITY} from '../src/live-gift-quantity.mjs';
import {makeLiveGiftHandler} from '../api/live-gift.js';
import {CEO_ACCOUNT_IDS} from '../src/ceo-accounts.mjs';

test('integer custom quantities are bounded and totals never overflow',()=>{
  for(const v of [0,-1,1.5,'','0','1.5','1e3',100001,NaN,null])assert.equal(giftQuantity(v),null);
  assert.equal(giftQuantity('8'),8);
  assert.equal(giftQuantity(MAX_GIFT_QUANTITY),100000);
  assert.equal(giftTotal(100,8),800);
  assert.equal(giftTotal(Number.MAX_SAFE_INTEGER,2),null);
});
test('authorized owner quantity passes unchanged to native QA RPC; invalid amounts never reach backend',async()=>{
  const actor=CEO_ACCOUNT_IDS[0],room='00000000-0000-0000-0000-000000000009';
  const calls=[];
  const handler=makeLiveGiftHandler({env:{VITE_SUPABASE_URL:'https://fixture.supabase.co',VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_fixture'},fetchImpl:async(url,options)=>{
    if(url.endsWith('/get_fameverse_gift_catalog'))return Response.json([{gift_id:'welcome-to-fameverse',label:'Welcome to Fameverse',cost_coins:100,cinematic:true,video_url:'https://example.com/w.mp4'}]);
   if(url.endsWith('/auth/v1/user'))return Response.json({id:actor});
    if(url.includes('/account_roles?'))return Response.json([{role:'owner'}]);
    if(url.endsWith('/get_my_fameverse_policy_status'))return Response.json([{user_id:actor,policy_version:'2026-10',decision:'accepted'}]);
    if(url.includes('/live_rooms?'))return Response.json([{id:room,host_user_id:actor,status:'live',ended_at:null}]);
    calls.push([url.split('/').at(-1),JSON.parse(options.body)]);
    return Response.json([{wallet_balance:4,level:1}]);
  }});
  const req=q=>new Request('https://fixture.invalid/api/live-gift',{method:'POST',headers:{authorization:'Bearer one.two.three'},body:JSON.stringify({p_room_id:room,p_gift_id:'welcome-to-fameverse',p_quantity:q})});
  for(const q of [0,1.5,100001,'8'])assert.equal((await handler(req(q))).status,400);
  assert.equal(calls.length,0);
  assert.equal((await handler(req(8))).status,200);
  assert.deepEqual(calls,[['record_beta_gift',{p_room_id:room,p_gift_id:'welcome-to-fameverse',p_quantity:8}]]);
});
