import test from 'node:test';
import assert from 'node:assert/strict';
import {createCommunityData} from '../src/community-data.mjs';

const signal=()=>new AbortController().signal;
const stable={user:{id:'actor'},access_token:'fixture'};
function fixture(pages){
  const calls=[];
  const client={auth:{getSession:async()=>({data:{session:stable}})},from(table){
    assert.equal(table,'follows');
    let column,filter,id,offset;
    return {select(c){column=c;return this;},eq(f,v){filter=f;id=v;return this;},
      order(c){assert.equal(c,column);return this;},range(a,b){assert.equal(b,a+499);offset=a;return this;},
      async abortSignal(){calls.push({column,filter,id,offset});return {data:pages(column,offset)};}};
  }};
  return {calls,api:createCommunityData(client,'actor')};
}
test('Following pages retain insertion order and deduplicate IDs across page boundaries',async()=>{
  const {api,calls}=fixture((column,offset)=>offset===0
    ?Array.from({length:500},(_,i)=>({[column]:'id'+i}))
    :[{[column]:'id499'},{[column]:'id500'}]);
  const ids=await api.followingIds(signal());
  assert.equal(ids.size,501);
  assert.deepEqual([...ids].slice(-2),['id499','id500']);
  assert.deepEqual(calls,[0,500].map(offset=>({column:'following_id',filter:'follower_id',id:'actor',offset})));
});
test('connection counts page both directional queries without counting duplicates as friends',async()=>{
  const {api,calls}=fixture((column,offset)=>column==='follower_id'?
    offset===0?Array.from({length:500},(_,i)=>({[column]:'id'+i})):[{[column]:'id499'}]:
    [{[column]:'id499'},{[column]:'other'}]);
  assert.deepEqual(await api.connections('profile',signal()),{followers:500,following:2,friends:1});
  assert.equal(calls.length,3);
  assert.ok(calls.every(c=>c.id==='profile'&&c.column!==c.filter));
});
test('malformed pages preserve caller-specific failure text and reject malformed IDs',async()=>{
  const {api}=fixture(()=>null);
  await assert.rejects(api.followingIds(signal()),/Following unavailable/);
  await assert.rejects(api.connections('profile',signal()),/Connections unavailable/);
  const invalid=fixture(()=>[{following_id:7,follower_id:7}]).api;
  await assert.rejects(invalid.followingIds(signal()),/Invalid connection/);
  await assert.rejects(invalid.connections('profile',signal()),/Invalid connection/);
});
test('aborted reads do not issue pagination requests',async()=>{
  const {api,calls}=fixture(()=>[]);
  const controller=new AbortController();controller.abort();
  await assert.rejects(api.followingIds(controller.signal),/Cancelled/);
  assert.deepEqual(calls,[]);
});
