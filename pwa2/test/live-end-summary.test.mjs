import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHostTransport} from '../src/host-transport.mjs';
const read=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8');
test('end summary stays visible until explicit Done returns Home',()=>{
  assert.match(read('host-live.jsx'),/if\(summary\)return <EndLiveSummaryPanel/);
  assert.match(read('community.jsx'),/closeHost=React.useCallback\(\(\)=>\{setBroadcasting\(null\);setWatching\(null\);setLiveLane\(\[\]\);setSelected\(null\);setTab\('home'\);\}/);
});
test('ending an actual broadcast disables both capture devices before leaving',async()=>{
  const events=[],room={id:'room',title:'Live'},profile={id:'host'};
  const transport=createHostTransport({user:profile,profile,draft:{},roomData:{open:async()=>room,end:async()=>events.push('end')},getCredentials:async()=>({userId:'host',callId:'fv_room'}),makeClient:()=>({call:()=>({getOrCreate:async()=>{},camera:{enable:async()=>{},disable:async()=>events.push('camera-off')},microphone:{enable:async()=>{},disable:async()=>events.push('mic-off')},join:async()=>{},goLive:async()=>{},stopLive:async()=>events.push('stop'),leave:async()=>events.push('leave')}),disconnectUser:async()=>events.push('disconnect')}),probeMedia:async()=>{},onJoined:()=>{},onEnded:()=>events.push('ended'),onError:()=>{},scheduler:{setInterval:()=>1,clearInterval:()=>{}}});
  await transport.start();await transport.stop();
  assert.deepEqual(events,['camera-off','mic-off','stop','camera-off','mic-off','leave','disconnect','end','ended']);
});
import {loadEndLiveSummary} from '../src/end-live-summary-data.mjs';
function summaryFixture(rows){
  const query=value=>({select(){return this},eq(){return this},order(){return this},limit(){return this},abortSignal:async()=>({data:value})});
  return {client:{auth:{getSession:async()=>({data:{session:{user:{id:'host'},access_token:'fixture'}}})},from:()=>query(rows),rpc:()=>query([{gift_id:'rose',label:'Rose',cost_coins:1,symbol:'🌹'}])},data:{profile:async id=>({name:id})},room:{id:'room',title:'Title',host:{id:'host'}},userId:'host',startedAt:100,endedAt:2100,viewerCount:3};
}
test('summary aggregates verified unique receipts excluding host QA and keeps sender identity',async()=>{
  const row={id:'real',sender_user_id:'viewer',gift_id:'rose',quantity:2,coins_spent:4};
  const summary=await loadEndLiveSummary(summaryFixture([row,row,{...row,id:'qa',sender_user_id:'host'}]));
  assert.equal(summary.giftsAvailable,true);assert.equal(summary.giftCount,2);assert.equal(summary.totalGiftCoins,4);
  assert.equal(summary.durationMs,2000);assert.equal(summary.viewerCount,3);
  assert.equal(summary.gifters[0].sender,'viewer');
});
test('capped receipt set is not reported as zero or a complete total',async()=>{
  const summary=await loadEndLiveSummary(summaryFixture(Array(500).fill({})));
  assert.equal(summary.giftsAvailable,false);assert.equal(summary.giftCount,null);
});
test('repeated stop does not repeat summary or device shutdown',async()=>{
 const events=[];
 const call={getOrCreate:async()=>{},camera:{enable:async()=>{},disable:async()=>events.push('camera')},microphone:{enable:async()=>{},disable:async()=>events.push('mic')},join:async()=>{},goLive:async()=>{},stopLive:async()=>{},leave:async()=>{}};
 const profile={id:'host'},t=createHostTransport({user:profile,profile,draft:{},roomData:{open:async()=>({id:'room'}),end:async()=>{}},getCredentials:async()=>({userId:'host',callId:'fv_room'}),makeClient:()=>({call:()=>call,disconnectUser:async()=>{}}),probeMedia:async()=>{},onJoined:()=>{},onEnded:()=>events.push('ended'),onError:()=>{},scheduler:{setInterval:()=>1,clearInterval:()=>{}}});
 await t.start();await t.stop();await t.stop();assert.deepEqual(events,['camera','mic','camera','mic','ended']);
});
test('failed leave or disconnect remains retryable without a second stop-live or premature summary',async()=>{
 const events=[];let leaveAttempts=0,disconnectAttempts=0;
 const call={getOrCreate:async()=>{},camera:{enable:async()=>{},disable:async()=>events.push('camera')},microphone:{enable:async()=>{},disable:async()=>events.push('mic')},join:async()=>{},goLive:async()=>{},stopLive:async()=>events.push('stop-live'),leave:async()=>{events.push('leave');if(++leaveAttempts===1)throw Error('leave failed');}};
 const profile={id:'host'},t=createHostTransport({user:profile,profile,draft:{},roomData:{open:async()=>({id:'room'}),end:async()=>events.push('room-end')},getCredentials:async()=>({userId:'host',callId:'fv_room'}),makeClient:()=>({call:()=>call,disconnectUser:async()=>{events.push('disconnect');if(++disconnectAttempts===1)throw Error('disconnect failed');}}),probeMedia:async()=>{},onJoined:()=>{},onEnded:()=>events.push('ended'),onError:()=>{},scheduler:{setInterval:()=>1,clearInterval:()=>{}}});
 await t.start();await assert.rejects(t.stop(),/leave failed/);
 assert.equal(events.includes('ended'),false);
 await assert.rejects(t.stop(),/disconnect failed/);assert.equal(events.includes('ended'),false);
 await t.stop();await t.stop();
 assert.deepEqual(events,['camera','mic','stop-live','camera','mic','leave','room-end','leave','disconnect','disconnect','ended']);
});

test('session duration uses matched Stream timestamps, not cleanup or client clock',async()=>{
 const start='2026-12-23T00:00:00.000Z',end='2026-12-23T00:01:03.000Z';
 const call={getOrCreate:async()=>{},camera:{enable:async()=>{},disable:async()=>{}},microphone:{enable:async()=>{},disable:async()=>{}},join:async()=>{},goLive:async()=>({call:{session:{id:'session',live_started_at:start}}}),stopLive:async()=>({call:{session:{id:'session',live_started_at:start,live_ended_at:end}}}),leave:async()=>{}};
 const profile={id:'host'};let timing;
 const t=createHostTransport({user:profile,profile,draft:{},roomData:{open:async()=>({id:'room'}),end:async()=>{}},getCredentials:async()=>({userId:'host',callId:'fv_room'}),makeClient:()=>({call:()=>call,disconnectUser:async()=>{}}),probeMedia:async()=>{},onJoined:()=>{},onEnded:result=>{timing=result;},onError:()=>{},scheduler:{setInterval:()=>1,clearInterval:()=>{}}});
 await t.start();await t.stop();
 assert.deepEqual(timing,{startedAt:Date.parse(start),endedAt:Date.parse(end)});
 const summary=await loadEndLiveSummary({...summaryFixture([]),...timing});
 assert.equal(summary.durationMs,63000);
 const unknown=await loadEndLiveSummary({...summaryFixture([]),startedAt:null,endedAt:null});
 assert.equal(unknown.durationMs,null);
 assert.equal((await loadEndLiveSummary({...summaryFixture([]),startedAt:2100,endedAt:100})).durationMs,null);
});
