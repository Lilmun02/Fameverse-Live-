import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCommunityData} from '../src/community-data.mjs';
const source=readFileSync(new URL('../src/community.jsx',import.meta.url),'utf8');
const session={user:{id:'owner'},access_token:'test-token'};
test('Discover reads authenticated follow relationships without fabricated IDs',async()=>{
  const calls=[];
  const client={auth:{getSession:async()=>({data:{session}})},from(table){
    calls.push(table);
    return {select(field){assert.equal(field,'following_id');return this;},eq(field,id){assert.equal(field,'follower_id');assert.equal(id,'owner');return this;},order(){return this;},range(from,to){assert.equal(from,0);assert.equal(to,499);return this;},abortSignal(){return Promise.resolve({data:[{following_id:'one'},{following_id:'one'},{following_id:'two'}]});}};
  }};
  assert.deepEqual([...await createCommunityData(client,'owner').followingIds(new AbortController().signal)],['one','two']);
  assert.deepEqual(calls,['follows']);
});
test('Discover creator counts come from existing recommendation RPC',async()=>{
  const client={auth:{getSession:async()=>({data:{session}})},rpc(name,args){
    assert.equal(name,'get_recommended_creators_v2');assert.equal(args.p_exclude_user_id,'owner');
    return {abortSignal:async()=>({data:[{id:'one',display_name:'One',follower_count:12},{id:'two',display_name:'Two',follower_count:null}]})};
  }};
  const result=await createCommunityData(client,'owner').discoverCreators('',new AbortController().signal);
  assert.deepEqual(result.map(p=>p.followerCount),[12,null]);
});
test('native Discover surface contains real filtering and live title search',()=>{
  assert.match(source,/\['All','Live','Creators','Rising','Following'\]/);
  assert.match(source,/data\.followingIds\(signal\)/);
  assert.match(source,/room\.title,room\.host\.name,room\.host\.username/);
  assert.match(source,/following\.has\(room\.host\.id\)/);
  assert.match(source,/following\.has\(profile\.id\)/);
  assert.match(source,/native-discover-grid/);
});

test('Discover has a native profile entry and account-gated direct follow action',()=>{
  assert.match(source,/className="fv-discover-profile" aria-label="Open profile"/);
  assert.match(source,/data\.toggleFollow\(profile\.id,!following,controller\.signal\)/);
  assert.match(source,/allowed=\{accepted\}/);
  assert.match(source,/if\(!allowed\|\|pending\.current\)return/);
  assert.match(source,/following=\{overrides\[p\.id\]\?\?result\.following\.has\(p\.id\)\}/);
});

test('live cards use separate viewer count display, never tap totals or an eye',()=>{
  const count=readFileSync(new URL('../src/room-viewer-count.jsx',import.meta.url),'utf8');
  assert.match(source,/<RoomViewerCount count=\{room\.viewerCount\}/);
  assert.equal((source.match(/<LiveRoomButton room=\{room\} onWatch=\{onWatch\}/g)||[]).length,2);
  assert.match(count,/data-symbol="human"/);
  assert.match(count,/Viewer count unavailable/);
  assert.doesNotMatch(count,/fame_taps|room\.taps|data-symbol="eye"/);
});
