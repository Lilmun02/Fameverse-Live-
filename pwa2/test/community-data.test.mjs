import test from 'node:test';
import assert from 'node:assert/strict';
import { createCommunityData, normalizeRooms, filterCreators, profileFromRow } from '../src/community-data.mjs';
const session = { user:{id:'account-a'}, access_token:'fixture-token' };
const signal = new AbortController().signal;
function fixture(rows, sessions = [session, session]) {
  const calls = [];
  const client = { auth:{ async getSession() { return {data:{session:sessions.shift()}}; } },
    rpc(name, args) { calls.push([name,args]); return {async abortSignal(){return {data:rows,error:null};}}; } };
  return { calls, data:createCommunityData(client,'account-a') };
}
test('live listings use the real RPC and never present tap totals as views', async () => {
  const {data,calls} = fixture([{room_id:'room',host_user_id:'host',host_display_name:'Host',title:'Actual live',fame_taps:900}]);
  const rooms = await data.rooms(signal);
  assert.equal(calls[0][0],'get_active_live_rooms_v2');
  assert.equal(calls[0][1].p_exclude_user_id,'account-a');
  assert.equal(rooms[0].host.name,'Host');
  assert.equal(rooms[0].title,'Actual live');
  assert.equal('viewerCount' in rooms[0],false);
});
test('missing or malformed room and profile records are ignored', () => {
  assert.deepEqual(normalizeRooms([{room_id:'room'}]),[]);
  assert.equal(profileFromRow({}),null);
});
test('creator search matches actual returned names and handles', () => {
  const people = [profileFromRow({id:'a',display_name:'Creator One',username:'example'}), profileFromRow({id:'b',username:'other'})];
  assert.deepEqual(filterCreators(people,'@EXAMPLE').map(p=>p.id),['a']);
  assert.deepEqual(filterCreators(people,'missing'),[]);
});
test('wrong account never issues a data request', async () => {
  const {data,calls} = fixture([], [{...session,user:{id:'different'}}]);
  await assert.rejects(data.rooms(signal), /Session changed/);
  assert.deepEqual(calls,[]);
});
test('stale account response is discarded', async () => {
  const {data} = fixture([], [session,{...session,user:{id:'different'}}]);
  await assert.rejects(data.creators(signal), /Session changed/);
});
test('policy status cannot be attributed to another account', async () => {
  const {data} = fixture([{user_id:'different',policy_version:'2026-10',decision:'accepted'}]);
  assert.equal(await data.policy(signal),'unavailable');
});

function miniFixture({level=7,policy='accepted',followed=true,reciprocal=false,badgeError=false}={}){
  const calls=[];
  const client={auth:{async getSession(){return {data:{session}};}},
    from(table){const filters={};return {select(){return this;},eq(key,value){filters[key]=value;return this;},maybeSingle(){return this;},async abortSignal(){
      calls.push({table,filters});
      if(table==='profiles')return {data:{id:filters.id,display_name:'Real',username:'real',avatar_url:null}};
      if(table==='gifter_stats')return badgeError?{error:Error('unavailable')}:{data:{user_id:filters.user_id,level}};
      if(table==='follows')return {data:(filters.follower_id==='account-a'?followed:reciprocal)?{following_id:filters.following_id}:null};
      throw Error('Unexpected table');
    }};},
    rpc(){return {async abortSignal(){return {data:[{user_id:'account-a',policy_version:'2026-10',decision:policy}]};}};}
  };
  return {data:createCommunityData(client,'account-a'),calls};
}
test('live mini profile retrieves real gifter level and current follow relationship',async()=>{
  const {data,calls}=miniFixture();
  const profile=await data.liveMiniProfile('account-b',signal);
  assert.equal(profile.id,'account-b');assert.equal(profile.gifterLevel,7);
  assert.equal(profile.following,true);assert.equal(profile.canFollow,true);
  assert.ok(calls.some(x=>x.table==='gifter_stats'&&x.filters.user_id==='account-b'));
});
test('unavailable badge data is not fabricated and cannot block comment profile',async()=>{
  const {data}=miniFixture({badgeError:true});
  const p=await data.liveCommentProfile('account-b',signal);
  assert.equal(p.name,'Real');assert.equal(p.gifterLevel,null);
});
test('self-follow and unsigned-policy follow action are unavailable',async()=>{
  assert.equal((await miniFixture().data.liveMiniProfile('account-a',signal)).canFollow,false);
  assert.equal((await miniFixture({policy:'unsigned'}).data.liveMiniProfile('account-b',signal)).canFollow,false);
});
test('private profile lists reject other accounts and unsupported list types before reading',async()=>{
  const api=createCommunityData({},'self');
  await assert.rejects(api.ownConnections('other','following',0,signal),/Private connection/);
  await assert.rejects(api.ownConnections('self','friends',0,signal),/Private connection/);
});

test('mini profile treats only two verified follow edges as friends',async()=>{
  for(const [followed,reciprocal,friends] of [[true,true,true],[true,false,false],[false,true,false],[false,false,false]]){
    const {data}=miniFixture({followed,reciprocal});
    const profile=await data.liveMiniProfile('account-b',signal);
    assert.equal(profile.friends,friends);
    assert.equal(profile.following,followed);
  }
});
