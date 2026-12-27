import test from 'node:test';
import assert from 'node:assert/strict';
import {createHostTransport} from '../src/host-transport.mjs';
const user={id:'host'},profile={id:'host'},draft={title:'Hello',goal:''},room={id:'room',host:profile};
function setup(overrides={}){
  const events=[];let beat;
  const roomData={open:async()=>{events.push('open');return room;},heartbeat:async()=>events.push('heartbeat'),end:async r=>{assert.equal(r.id,room.id);events.push('end');}};
  const call={getOrCreate:async options=>{assert.deepEqual(options.data.members,[{user_id:'host',role:'host'}]);events.push('create');},camera:{disable:async()=>{},enable:async()=>events.push('camera')},microphone:{disable:async()=>{},enable:async()=>events.push('mic')},join:async()=>events.push('join'),goLive:async()=>events.push('live'),stopLive:async()=>events.push('stop'),leave:async()=>events.push('leave')};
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

async function settle(){for(let i=0;i<12;i++)await Promise.resolve();}
function heartbeatFixture(results){
  const beats=[];let attempt=0;
  const roomData={open:async()=>room,heartbeat:async()=>{beats.push(++attempt);const result=results[attempt-1];if(result)throw result;},end:async()=>{}};
  return {...setup({roomData}),beats};
}
test('one transient heartbeat failure recovers without ending the stream',async()=>{
  const {transport,events,beat,beats}=heartbeatFixture([Error('Network unavailable'),null,Error('Another temporary failure'),null]);
  await transport.start();
  for(let i=0;i<4;i++){beat();await settle();}
  assert.deepEqual(beats,[1,2,3,4]);
  assert.ok(!events.includes('stop'));assert.ok(!events.includes('error'));
  await transport.stop();
});
test('repeated heartbeat failure stops before stale listing cutoff',async()=>{
  const {transport,events,beat}=heartbeatFixture([Error('Network unavailable'),Error('Still offline')]);
  await transport.start();beat();await settle();assert.ok(!events.includes('stop'));
  beat();await settle();await transport.stop();
  assert.ok(events.includes('error'));assert.ok(events.includes('stop'));assert.ok(events.includes('ended'));
});
test('authoritative ended room or changed account stops without retry',async()=>{
  for(const code of ['LIVE_ROOM_INACTIVE','LIVE_ACCOUNT_CHANGED']){
    const {transport,events,beat,beats}=heartbeatFixture([Object.assign(Error('Authority denied'),{code})]);
    await transport.start();beat();await settle();await transport.stop();
    assert.deepEqual(beats,[1]);assert.ok(events.includes('error'));assert.ok(events.includes('stop'));
  }
});

test('SDK default-on initialization cannot prompt before the single explicit capture attempt',async()=>{
  let prompts=0;
  const states={camera:undefined,mic:undefined};
  const camera={disable:async()=>{states.camera='disabled';},enable:async()=>{prompts++;throw Object.assign(Error('Permission dismissed'),{name:'NotAllowedError'});}};
  const microphone={disable:async()=>{states.mic='disabled';},enable:async()=>{prompts++;}};
  const call={camera,microphone,getOrCreate:async()=>{
    // SDK applies default-on settings for pristine devices, swallowing errors.
    if(states.camera===undefined)await camera.enable().catch(()=>{});
    if(states.mic===undefined)await microphone.enable().catch(()=>{});
  },leave:async()=>{},join:async()=>{},goLive:async()=>{}};
  const {transport,events}=setup({makeClient:()=>({call:()=>call,disconnectUser:async()=>{}})});
  await transport.start();
  assert.equal(prompts,1);
  assert.ok(events.includes('error'));
  assert.ok(!events.includes('joined'));
});

test('publication waits for the SDK-owned preview to decode and cancellation releases capture',async()=>{
  let ready,seen;const gate=new Promise(resolve=>{ready=resolve;});
  const {transport,events}=setup({previewCapture:async(_call,signal)=>{seen=signal;await gate;}});
  const start=transport.start();
  while(!seen&&!events.includes('live'))await new Promise(resolve=>setImmediate(resolve));
  assert.ok(seen,'preview callback must run before publishing');
  assert.ok(!events.includes('live'));
  const stop=transport.stop();ready();
  await start;await stop;assert.ok(seen.aborted);
  assert.ok(!events.includes('live'));
  assert.ok(events.includes('ended'));
});
