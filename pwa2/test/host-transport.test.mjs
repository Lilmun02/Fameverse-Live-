import test from 'node:test';
import assert from 'node:assert/strict';
import {createHostTransport} from '../src/host-transport.mjs';
const user={id:'host'},profile={id:'host'},draft={title:'Hello',goal:''},room={id:'room',host:profile};
function setup(overrides={}){
  const events=[];let beat;
  const roomData={open:async()=>{events.push('open');return room;},heartbeat:async()=>events.push('heartbeat'),end:async r=>{assert.equal(r.id,room.id);events.push('end');}};
  const call={getOrCreate:async options=>{assert.deepEqual(options.data.members,[{user_id:'host',role:'host'}]);events.push('create');},camera:{enable:async()=>events.push('camera')},microphone:{enable:async()=>events.push('mic')},join:async()=>events.push('join'),goLive:async()=>events.push('live'),stopLive:async()=>events.push('stop'),leave:async()=>events.push('leave')};
  const transport=createHostTransport({roomData,user,profile,draft,probeMedia:async()=>events.push('permission'),getCredentials:async()=>({userId:'host',callId:'fv_room'}),makeClient:()=>({call:()=>call,disconnectUser:async()=>events.push('disconnect')}),onJoined:()=>events.push('joined'),onEnded:()=>events.push('ended'),onError:()=>events.push('error'),scheduler:{setInterval(fn,ms){assert.equal(ms,15000);beat=fn;return 1;},clearInterval(){events.push('clear');}},...overrides});
  return {transport,events,beat:()=>beat?.()};
}
test('host verifies media before opening room and shuts down broadcast and room',async()=>{
  const {transport,events,beat}=setup();await transport.start();beat();await Promise.resolve();await transport.stop();
  assert.deepEqual(events,['permission','open','create','camera','mic','join','live','joined','heartbeat','clear','stop','leave','disconnect','end','ended']);
});
test('permission denial opens no room',async()=>{
  const {transport,events}=setup({probeMedia:async()=>{throw Error('denied');}});await transport.start();assert.deepEqual(events,['error']);
});
test('wrong credential closes only the newly created room',async()=>{
  const {transport,events}=setup({getCredentials:async()=>({userId:'other',callId:'fv_room'})});await transport.start();assert.deepEqual(events,['permission','open','end','error']);
});
test('cancel during credential issuance closes room without starting Stream',async()=>{
  let resolve;const pending=new Promise(r=>{resolve=r;});
  const {transport,events}=setup({getCredentials:()=>pending});
  const start=transport.start();while(!events.includes('open'))await Promise.resolve();
  const stop=transport.stop();resolve({userId:'host',callId:'fv_room'});await start;await stop;
  assert.ok(events.includes('end'));assert.ok(!events.includes('live'));
});

test('capture verification failure closes room before broadcasting',async()=>{
  const phases=[];
  const {transport,events}=setup({verifyCapture:()=>{throw Error('No camera track');},onPhase:phase=>phases.push(phase)});
  await transport.start();
  assert.deepEqual(phases,['permission','room','credentials','create','media','join','capture']);
  assert.ok(!events.includes('live'));assert.ok(!events.includes('joined'));
  assert.deepEqual(events.slice(-4),['leave','disconnect','end','error']);
});
