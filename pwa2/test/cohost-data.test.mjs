import test from 'node:test';
import assert from 'node:assert/strict';
import {createCohostData} from '../src/cohost-data.mjs';
const host='11111111-1111-4111-8111-111111111111',guest='22222222-2222-4222-8222-222222222222',id='33333333-3333-4333-8333-333333333333';
const signal=()=>new AbortController().signal;
function fixture(userId=host,{accepted=true,changed=false,value=null}={}){
  let reads=0;const calls=[];
  const client={auth:{getSession:async()=>({data:{session:{user:{id:changed&&++reads>1?guest:userId},access_token:'token'}}})},rpc:(name,args)=>{calls.push([name,args]);return {abortSignal:async()=>({data:value,error:null})};}};
  return {calls,data:createCohostData({client,userId,room:{id,host:{id:host}},policy:async()=>accepted?'accepted':'declined'})};
}
test('host prepares only the selected non-host co-host using existing native RPC',async()=>{
  const f=fixture();await f.data.prepare(guest,signal());
  assert.deepEqual(f.calls,[['prepare_fameverse_live_cohost',{p_room_id:id,p_cohost_user_id:guest}]]);
  assert.throws(()=>f.data.prepare(host,signal()));
  assert.throws(()=>fixture(guest).data.prepare(host,signal()));
});
test('approved guest activates and renews; host may not activate or renew',async()=>{
  const f=fixture(guest);await f.data.activate(signal());await f.data.renew(signal());
  assert.deepEqual(f.calls.map(c=>c[0]),['activate_fameverse_live_cohost','renew_fameverse_live_cohost']);
  assert.throws(()=>fixture().data.activate(signal()));
  assert.throws(()=>fixture().data.renew(signal()));
});
test('declined policy prevents publishing but permits cleanup',async()=>{
  const f=fixture(guest,{accepted:false});await assert.rejects(f.data.activate(signal()),/acceptance/);
  assert.equal(f.calls.length,0);await f.data.clear(signal());
  assert.deepEqual(f.calls,[['clear_fameverse_live_cohost',{p_room_id:id}]]);
});
test('switched session does not send RPC; coin receipts cannot be fabricated',async()=>{
  const f=fixture(host,{changed:true});await assert.rejects(f.data.prepare(guest,signal()),/Session changed/);assert.equal(f.calls.length,0);
  assert.equal(await fixture(host,{value:'123'}).data.coins(guest,signal()),123);
  await assert.rejects(fixture(host,{value:null}).data.coins(guest,signal()),/Unverified/);
});
