import test from 'node:test';
import assert from 'node:assert/strict';
import {createViewerTransport} from '../src/viewer-transport.mjs';
const user={id:'viewer'},room={id:'room'};
function setup(overrides={}){
  const events=[];
  const call={camera:{disable:async()=>events.push('camera off')},microphone:{disable:async()=>events.push('mic off')},join:async options=>{assert.deepEqual(options,{create:false});events.push('join');},leave:async()=>events.push('leave')};
  const client={call:(type,id)=>{assert.equal(type,'livestream');assert.equal(id,'fv_room');return call;},disconnectUser:async()=>events.push('disconnect')};
  const transport=createViewerTransport({user,room,getCredentials:async()=>({userId:'viewer',callId:'fv_room'}),makeClient:()=>client,onJoined:()=>events.push('joined'),onError:()=>events.push('error'),...overrides});
  return {events,transport};
}
test('viewer disables capture, joins existing call, releases once',async()=>{
  const {events,transport}=setup();await transport.start();await transport.start();await transport.dispose();await transport.dispose();
  assert.deepEqual(events,['camera off','mic off','join','joined','leave','disconnect']);
});
test('wrong-room credential never creates a client',async()=>{
  const {events,transport}=setup({getCredentials:async()=>({userId:'viewer',callId:'other'}),makeClient:()=>assert.fail('wrong room')});
  await transport.start();await transport.dispose();assert.deepEqual(events,['error']);
});
test('closing pending viewer prevents transport creation',async()=>{
  let finish;const pending=new Promise(resolve=>{finish=resolve;});
  const {events,transport}=setup({getCredentials:()=>pending,makeClient:()=>assert.fail('cancelled viewer')});
  transport.start();const disposed=transport.dispose();finish({userId:'viewer',callId:'fv_room'});await disposed;assert.deepEqual(events,[]);
});

test('failed release is not treated as safe to join another live',async()=>{
  const events=[];
  const call={camera:{disable:async()=>{}},microphone:{disable:async()=>{}},join:async()=>{},leave:async()=>{events.push('leave');throw Error('leave failed');}};
  const transport=createViewerTransport({user,room,getCredentials:async()=>({userId:'viewer',callId:'fv_room'}),makeClient:()=>({call:()=>call,disconnectUser:async()=>events.push('disconnect')}),onJoined:()=>{},onError:()=>{}});
  await transport.start();await assert.rejects(transport.dispose(),/leave failed/);
  assert.deepEqual(events,['leave','disconnect']);
});

test('failed camera/join startup cleanup cannot silently permit a retry session',async()=>{
  const events=[];
  const call={camera:{disable:async()=>{}},microphone:{disable:async()=>{}},
    join:async()=>{throw Error('join failed');},leave:async()=>{events.push('leave');throw Error('leave failed');}};
  const transport=createViewerTransport({user,room,getCredentials:async()=>({userId:'viewer',callId:'fv_room'}),
    makeClient:()=>({call:()=>call,disconnectUser:async()=>events.push('disconnect')}),
    onJoined:()=>assert.fail('unexpected join'),onError:error=>events.push(error.message)});
  await transport.start();
  await assert.rejects(transport.dispose(),/leave failed/);
  assert.deepEqual(events,['leave','disconnect','leave failed']);
});
