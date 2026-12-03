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
