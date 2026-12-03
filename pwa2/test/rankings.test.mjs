import test from 'node:test';
import assert from 'node:assert/strict';
import { rankingArgs, nextRankingReset, rankingCountdown, normalizeRankings } from '../src/rankings.mjs';
import { createCommunityData } from '../src/community-data.mjs';
const row = {rank_position:1,user_id:'a',display_name:'Creator',username:'creator',score:12};

test('approved categories map to actual score sources',()=>{
  assert.deepEqual(rankingArgs('creators','daily'),{p_kind:'creators',p_window:'daily',p_limit:100});
  assert.deepEqual(rankingArgs('pulse','weekly'),{p_kind:'supporters',p_window:'weekly',p_limit:100});
  assert.deepEqual(rankingArgs('taps','daily'),{p_kind:'pulse',p_window:'daily',p_limit:100});
  assert.throws(()=>rankingArgs('supporters','daily'));
  assert.throws(()=>rankingArgs('creators','all'));
});
test('daily reset uses UTC regardless of local offset',()=>{
  const now=new Date('2026-12-05T18:59:59-05:00');
  assert.equal(nextRankingReset('daily',now),Date.parse('2026-12-06T00:00:00Z'));
  assert.deepEqual(rankingCountdown('daily',now),{days:0,hours:0,minutes:0,seconds:1});
});
test('weekly reset is Sunday midnight UTC, including exact rollover',()=>{
  assert.equal(nextRankingReset('weekly',new Date('2026-12-05T23:59:59Z')),Date.parse('2026-12-06T00:00:00Z'));
  assert.equal(nextRankingReset('weekly',new Date('2026-12-06T00:00:00Z')),Date.parse('2026-12-13T00:00:00Z'));
  assert.deepEqual(rankingCountdown('weekly',new Date('2026-12-06T00:00:00Z')),{days:7,hours:0,minutes:0,seconds:0});
});
test('only real positive scores and server ranks are shown',()=>{
  assert.deepEqual(normalizeRankings([]),[]);
  const results=normalizeRankings([{...row,rank_position:4,user_id:'b',score:'9007199254740993'},row]);
  assert.deepEqual(results.map(r=>[r.rank,r.id,r.score]),[[1,'a','12'],[4,'b','9007199254740993']]);
  for(const invalid of [{...row,score:0},{...row,score:9007199254740992},{...row,rank_position:101}])assert.throws(()=>normalizeRankings([invalid]));
  assert.throws(()=>normalizeRankings([row,row]));
});
test('rankings use the authoritative RPC and reject changed account',async()=>{
  const calls=[];let switched=false,changeDuringRead=false;
  const client={auth:{getSession:async()=>({data:{session:{user:{id:switched?'other':'me'},access_token:'token'}}})},
    rpc(name,args){calls.push([name,args]);return {abortSignal:async()=>{if(changeDuringRead)switched=true;return {data:[row]};}};}};
  const data=createCommunityData(client,'me');
  const signal=new AbortController().signal;
  assert.equal((await data.rankings('pulse','weekly',signal))[0].score,'12');
  assert.deepEqual(calls,[['get_fameverse_rankings_v2',{p_kind:'supporters',p_window:'weekly',p_limit:100}]]);
  changeDuringRead=true;
  await assert.rejects(data.rankings('taps','daily',signal),/Session changed/);
});
