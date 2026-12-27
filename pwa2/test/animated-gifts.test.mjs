import test from 'node:test';
import assert from 'node:assert/strict';
import {makeLiveGiftHandler} from '../api/live-gift.js';
import {CEO_ACCOUNT_IDS} from '../src/ceo-accounts.mjs';
import {normalizeGiftCatalog,giftTrayMediaCatalog} from '../src/live-gifts-data.mjs';

const actor=CEO_ACCOUNT_IDS[0],room='00000000-0000-0000-0000-000000000009';
const movie={gift_id:'welcome-to-fameverse',label:'Welcome to Fameverse',cost_coins:100,category:'fameverse',cinematic:true,video_url:'https://example.com/welcome.mp4'};
const rose={gift_id:'rose',label:'Rose',cost_coins:1,category:'classic',cinematic:false,symbol:'🌹'};
const invalid=[rose,{...movie,video_url:null},{...movie,video_url:'http://example.com/w.mp4'},
  {...movie,video_url:'https://example.com/thumbnail.png?file=.mp4'},
  {...movie,category:'private'},{...movie,gift_id:'pocket-comet'},{...movie,gift_id:'fame-burst'},
  {...movie,active:false},{...movie,cinematic:'true'},{...movie,video_url:'https://user:password@example.com/movie.mp4'}];

test('only unique active animations qualify, independent of cost, while old receipts retain their labels',()=>{
  const history=normalizeGiftCatalog([rose,movie]);
  assert.equal(history.find(g=>g.id==='rose').label,'Rose');
  for(const bad of invalid)assert.deepEqual(giftTrayMediaCatalog(normalizeGiftCatalog([bad])),[]);
  assert.deepEqual(giftTrayMediaCatalog(normalizeGiftCatalog([movie,movie])),[]);
  const one={...movie,gift_id:'approved-animation',cost_coins:1,video_url:'https://example.com/gift.webm?sig=x'};
  assert.deepEqual(giftTrayMediaCatalog(normalizeGiftCatalog([null,{},one,rose,movie])).map(g=>g.id),[one.gift_id,movie.gift_id]);
});

async function attempt(catalog,giftId,host){
  const writes=[];
  const handler=makeLiveGiftHandler({
    env:{VITE_SUPABASE_URL:'https://fixture.supabase.co',VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_fixture'},
    fetchImpl:async(url,options)=>{
      if(url.endsWith('/auth/v1/user'))return Response.json({id:actor});
      if(url.includes('/account_roles?'))return Response.json([{role:'owner'}]);
      if(url.endsWith('/get_my_fameverse_policy_status'))return Response.json([{user_id:actor,policy_version:'2026-10',decision:'accepted'}]);
      if(url.includes('/live_rooms?'))return Response.json([{id:room,host_user_id:host,status:'live',ended_at:null}]);
      if(url.endsWith('/get_fameverse_gift_catalog')){
        assert.deepEqual(JSON.parse(options.body),{});
        return catalog===null?new Response(null,{status:503}):Response.json(catalog);
      }
      writes.push([url.split('/').pop(),JSON.parse(options.body)]);
      return Response.json([{wallet_balance:123,level:1}]);
    }});
  const res=await handler(new Request('https://fixture.invalid/api/live-gift',{method:'POST',
    headers:{authorization:'Bearer one.two.three'},body:JSON.stringify({p_room_id:room,p_gift_id:giftId,p_quantity:8,cinematic:true,video_url:movie.video_url})}));
  return {status:res.status,writes};
}
test('stale client cannot submit a static, retired, private or unavailable gift to either send path',async()=>{
  for(const host of [actor,room]){
    for(const bad of invalid){
      const {status,writes}=await attempt([bad],bad.gift_id,host);
      assert.equal(status,409);assert.deepEqual(writes,[]);
    }
    for(const list of [null,[],[movie,movie],[rose],{}]){
      const {status,writes}=await attempt(list,movie.gift_id,host);
      assert.ok(status>=400);assert.deepEqual(writes,[]);
    }
    const {status,writes}=await attempt([movie,rose],movie.gift_id,host);
    assert.equal(status,200);
    assert.deepEqual(writes,[[host===actor?'record_beta_gift':'send_fameverse_gift',{p_room_id:room,p_gift_id:movie.gift_id,p_quantity:8}]]);
  }
});

import {giftPack,normalGiftTray,approvedPackUrl} from '../src/gift-pack.mjs';
test('only real backend IDs with the exact approved gift name, price and asset can be transaction eligible',async()=>{
  const rows=giftPack.map((p,i)=>({gift_id:'fixture-approved-'+i,label:p.label,cost_coins:p.cost,category:'fameverse',cinematic:true,video_url:approvedPackUrl(p)}));
  const absent=normalGiftTray([]);
  assert.equal(absent.length,8);
  assert.ok(absent.every(p=>p.id===null&&p.registered===false));
  const catalog=giftTrayMediaCatalog(normalizeGiftCatalog(rows));
  const tray=normalGiftTray(catalog);
  assert.equal(tray.length,8);
  assert.ok(tray.every(p=>p.registered&&p.pack&&p.id.startsWith('fixture-approved-')));
  for(const row of rows){
    assert.deepEqual(await attempt([row],row.gift_id,room),{status:200,writes:[['send_fameverse_gift',{p_room_id:room,p_gift_id:row.gift_id,p_quantity:8}]]});
    for(const invalid of [{...row,cost_coins:row.cost_coins+1},{...row,video_url:'https://example.com/substitute.webm'},{...row,label:'Unapproved replacement'}]){
      // A replacement name using the protected canonical media URL is also denied.
      assert.deepEqual(await attempt([invalid],row.gift_id,room),{status:409,writes:[]});
    }
    assert.deepEqual(await attempt([row,{...row,gift_id:'fixture-duplicate'}],row.gift_id,room),{status:409,writes:[]});
  }
  assert.deepEqual(await attempt([{...movie,gift_id:'rose',label:'Rose'}],'rose',room),{status:409,writes:[]});
});
