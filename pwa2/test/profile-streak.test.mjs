import test from 'node:test';
import assert from 'node:assert/strict';
import {createCommunityData} from '../src/community-data.mjs';
import {readFileSync} from 'node:fs';
const session={user:{id:'a'},access_token:'token'};
const signal=new AbortController().signal;
function fixture(rows){
  const calls=[];
  const client={auth:{getSession:async()=>({data:{session}})},rpc(name,args){calls.push([name,args]);return {abortSignal:async()=>({data:rows})};}};
  return {data:createCommunityData(client,'a'),calls};
}
test('app open uses authenticated server time with no caller-supplied identity or date',async()=>{
  const {data,calls}=fixture(null);await data.recordAppOpen(signal);
  assert.deepEqual(calls,[['record_daily_open_v2',undefined]]);
});
test('profile streak accepts only valid authoritative counts',async()=>{
  const {data,calls}=fixture([{current_days:5,best_days:12}]);
  assert.deepEqual(await data.profileStreak('b',signal),{current:5,best:12});
  assert.deepEqual(calls,[['get_profile_open_streak_v2',{p_user_id:'b'}]]);
  for(const rows of [[],[{current_days:6,best_days:4}],[{current_days:-1,best_days:4}],[{current_days:1.5,best_days:4}]])await assert.rejects(fixture(rows).data.profileStreak('b',signal),/Streak unavailable/);
});
test('foreground app open is independent of profile and spending',()=>{
  const src=readFileSync(new URL('../src/profile-streak.jsx',import.meta.url),'utf8');
  assert.match(src,/visibilitychange/);
  assert.doesNotMatch(src,/setInterval|setTimeout|gift|payment/);
  assert.match(src,/<small>Streak<\/small>/);
  assert.match(src,/<small>Best<\/small>/);
});
