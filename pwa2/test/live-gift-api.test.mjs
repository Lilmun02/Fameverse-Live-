import test from 'node:test';
import assert from 'node:assert/strict';
import {makeLiveGiftHandler} from '../api/live-gift.js';
import {CEO_ACCOUNT_IDS} from '../src/ceo-accounts.mjs';
const env={VITE_SUPABASE_URL:'https://fixture.supabase.co',VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_fixture'};
const recipient='00000000-0000-0000-0000-000000000009';
const req=()=>new Request('https://fixture.invalid/api/live-gift',{method:'POST',headers:{authorization:'Bearer one.two.three','content-type':'application/json'},body:JSON.stringify({p_room_id:recipient,p_gift_id:'welcome-to-fameverse',p_quantity:1})});
test('CEO accounts only, server identity and role and policy verified before existing gift RPC',async()=>{
 for(const [actor,role,decision,expected] of [[CEO_ACCOUNT_IDS[0],'owner','accepted',200],[CEO_ACCOUNT_IDS[1],'owner','accepted',200],[recipient,'owner','accepted',403],[CEO_ACCOUNT_IDS[0],'member','accepted',403],[CEO_ACCOUNT_IDS[0],'owner','declined',403]]){
  let sends=0;
  const handler=makeLiveGiftHandler({env,fetchImpl:async url=>{
   if(url.endsWith('/get_fameverse_gift_catalog'))return Response.json([{gift_id:'welcome-to-fameverse',label:'Welcome to Fameverse',cost_coins:100,cinematic:true,video_url:'https://example.com/w.mp4'}]);
   if(url.endsWith('/auth/v1/user'))return Response.json({id:actor});
   if(url.includes('/account_roles?'))return Response.json([{role}]);
   if(url.includes('/live_rooms?'))return Response.json([{id:recipient,host_user_id:recipient,status:'live',ended_at:null}]);
   if(url.endsWith('/get_my_fameverse_policy_status'))return Response.json([{user_id:actor,policy_version:'2026-10',decision}]);
   sends++;return Response.json([{wallet_balance:4,level:1}]);
  }});
  assert.equal((await handler(req())).status,expected);
  assert.equal(sends,expected===200?1:0);
 }
});

test('CEO solo-host QA uses record_beta_gift, never the cash gifting RPC',async()=>{
 for(const actor of CEO_ACCOUNT_IDS){
  const calls=[];
  const handler=makeLiveGiftHandler({env,fetchImpl:async(url,options)=>{
   if(url.endsWith('/get_fameverse_gift_catalog'))return Response.json([{gift_id:'welcome-to-fameverse',label:'Welcome to Fameverse',cost_coins:100,cinematic:true,video_url:'https://example.com/w.mp4'}]);
   if(url.endsWith('/auth/v1/user'))return Response.json({id:actor});
   if(url.includes('/account_roles?'))return Response.json([{role:'owner'}]);
   if(url.endsWith('/get_my_fameverse_policy_status'))return Response.json([{user_id:actor,policy_version:'2026-10',decision:'accepted'}]);
   if(url.includes('/live_rooms?'))return Response.json([{id:recipient,host_user_id:actor,status:'live',ended_at:null}]);
   calls.push([url.split('/').at(-1),JSON.parse(options.body)]);return Response.json([{wallet_balance:4,level:1}]);
  }});
  assert.equal((await handler(req())).status,200);
  assert.deepEqual(calls,[['record_beta_gift',{p_room_id:recipient,p_gift_id:'welcome-to-fameverse',p_quantity:1}]]);
 }
});

import {giftPack} from '../src/gift-pack.mjs';

test('none of the eight local preview package IDs can invoke a transaction without backend registration',async()=>{
  let sends=0;
  const actor=CEO_ACCOUNT_IDS[0];
  const handler=makeLiveGiftHandler({env,fetchImpl:async url=>{
    if(url.endsWith('/auth/v1/user'))return Response.json({id:actor});
    if(url.includes('/account_roles?'))return Response.json([{role:'owner'}]);
    if(url.endsWith('/get_my_fameverse_policy_status'))return Response.json([{user_id:actor,policy_version:'2026-10',decision:'accepted'}]);
    if(url.includes('/live_rooms?'))return Response.json([{id:recipient,host_user_id:actor,status:'live',ended_at:null}]);
    if(url.endsWith('/get_fameverse_gift_catalog'))return Response.json([{gift_id:'welcome-to-fameverse',label:'Welcome to Fameverse',cost_coins:100,cinematic:true,video_url:'https://example.com/w.mp4'}]);
    sends++;return Response.json([{wallet_balance:4,level:1}]);
  }});
  for(const gift of giftPack){
    const request=new Request('https://fixture.invalid/api/live-gift',{method:'POST',headers:{authorization:'Bearer one.two.three','content-type':'application/json'},body:JSON.stringify({p_room_id:recipient,p_gift_id:gift.id,p_quantity:1})});
    assert.equal((await handler(request)).status,409);
  }
  assert.equal(sends,0);
});

test('ordinary viewers and active co-host recipients use the existing funded contract; solo hosts cannot self-send',async()=>{
 const viewer='00000000-0000-0000-0000-000000000008',guest='00000000-0000-0000-0000-000000000007';
 for(const [actor,role,target,expected,expectedRpc] of [
   [viewer,'member',undefined,200,'send_fameverse_gift'],
   [viewer,'member',guest,200,'send_fameverse_gift'],
   [recipient,'member',undefined,403,null],
   [recipient,'member',guest,200,'send_fameverse_gift'],
   [viewer,'member',viewer,403,null],
   [viewer,'owner',undefined,403,null],
   [CEO_ACCOUNT_IDS[0],'member',undefined,403,null],
 ]){
  const calls=[];
  const handler=makeLiveGiftHandler({env,fetchImpl:async(url,opt)=>{
   if(url.endsWith('/auth/v1/user'))return Response.json({id:actor});
   if(url.includes('/account_roles?'))return Response.json([{role}]);
   if(url.endsWith('/get_my_fameverse_policy_status'))return Response.json([{user_id:actor,policy_version:'2026-10',decision:'accepted'}]);
   if(url.includes('/live_rooms?'))return Response.json([{id:recipient,host_user_id:recipient,status:'live',ended_at:null}]);
   if(url.endsWith('/get_fameverse_gift_catalog'))return Response.json([{gift_id:'welcome-to-fameverse',label:'Welcome to Fameverse',cost_coins:100,cinematic:true,video_url:'https://example.com/w.mp4'}]);
   calls.push([url.split('/').at(-1),JSON.parse(opt.body)]);return Response.json([{wallet_balance:4,level:1}]);
  }});
  const request=new Request('https://fixture.invalid/api/live-gift',{method:'POST',headers:{authorization:'Bearer one.two.three'},body:JSON.stringify({p_room_id:recipient,p_gift_id:'welcome-to-fameverse',p_quantity:1,...(target?{p_recipient_user_id:target}:{})})});
  assert.equal((await handler(request)).status,expected);
  assert.deepEqual(calls,expectedRpc?[[expectedRpc,{p_room_id:recipient,p_gift_id:'welcome-to-fameverse',p_quantity:1,...(target?{p_recipient_user_id:target}:{})}]]:[]);
 }
});
