import test from 'node:test';
import assert from 'node:assert/strict';
import {queryRoomViewerCounts} from '../src/room-viewer-source.mjs';
const row=(id,user)=>({cid:'livestream:fv_'+id,state:{session:{participants_count_by_role:{user,host:1}}}});
test('Stream viewer counts are independent from taps and never join a call',async()=>{
  let disconnected=0;
  const rooms=[{id:'a',taps:900},{id:'b',taps:500},{id:'c',taps:300}];
  const counts=await queryRoomViewerCounts({rooms,issue:async id=>{assert.equal(id,'a');return {};},makeClient:()=>({
    queryCalls:async query=>{assert.equal(query.watch,false);assert.deepEqual(query.filter_conditions.cid.$in,['livestream:fv_a','livestream:fv_b','livestream:fv_c']);return {calls:[row('a',0),row('b',7),row('c',-1),row('other',500)]};},
    disconnectUser:async()=>{disconnected++;}
  })});
  assert.deepEqual(counts,{a:0,b:7});assert.equal(disconnected,1);
});
test('missing permissions and aborted requests never fabricate viewer counts',async()=>{
  let disconnected=0;
  const counts=await queryRoomViewerCounts({rooms:[{id:'a'}],issue:async()=>({}),makeClient:()=>({queryCalls:async()=>{throw Error('Forbidden');},disconnectUser:async()=>{disconnected++;}})});
  assert.deepEqual(counts,{});assert.equal(disconnected,1);
  const controller=new AbortController();controller.abort();
  assert.deepEqual(await queryRoomViewerCounts({rooms:[{id:'a'}],signal:controller.signal,issue:async()=>assert.fail('Aborted')}),{});
});
