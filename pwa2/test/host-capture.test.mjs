import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {hasLiveTrack,assertLiveCapture,startupFailure} from '../src/host-capture.mjs';
const stream=(kind,readyState='live',enabled=true)=>({getTracks:()=>[{kind,readyState,enabled}]});
test('only enabled live SDK tracks count as capture',()=>{
  assert.equal(hasLiveTrack(stream('video'),'video'),true);
  assert.equal(hasLiveTrack(stream('video','ended'),'video'),false);
  assert.equal(hasLiveTrack(stream('video','live',false),'video'),false);
  assert.equal(hasLiveTrack(stream('audio'),'video'),false);
  assert.equal(hasLiveTrack(null,'video'),false);
  const call={camera:{state:{mediaStream:stream('video')}},microphone:{state:{mediaStream:stream('audio')}}};
  assert.doesNotThrow(()=>assertLiveCapture(call));
  assert.throws(()=>assertLiveCapture({...call,camera:{state:{mediaStream:null}}}),/Camera track unavailable/);
  assert.throws(()=>assertLiveCapture({...call,microphone:{state:{mediaStream:null}}}),/Microphone track unavailable/);
});
test('startup errors distinguish permission, room and credentials without leaking secrets',()=>{
  assert.match(startupFailure('permission'),/permissions/);
  assert.match(startupFailure('room'),/room/);
  assert.match(startupFailure('credentials'),/credentials/);
});
test('lazy host and viewer failures preserve a recovery route',()=>{
  const read=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8');
  assert.match(read('community.jsx'),/if\(broadcasting\)return <LiveErrorBoundary/);
  assert.match(read('community.jsx'),/if\(watching\)return <LiveErrorBoundary/);
  assert.match(read('live-error-boundary.jsx'),/getDerivedStateFromError/);
  assert.match(read('live-error-boundary.jsx'),/onClick=\{this.props.onExit\}/);
  assert.match(read('host-live.jsx'),/verifyCapture:assertLiveCapture/);
});
test('denied browser permission fails closed while prompt/unknown never guesses or requests capture',async()=>{
  const {checkCapturePermission}=await import('../src/host-capture.mjs');
  const states=[];
  const browser={permissions:{query:async({name})=>{states.push(name);return {state:name==='microphone'?'denied':'granted'};}}};
  await assert.rejects(checkCapturePermission(browser),/Microphone permission denied/);
  assert.deepEqual(states,['camera','microphone']);
  await checkCapturePermission({permissions:{query:async()=>({state:'prompt'})}});
  await checkCapturePermission({permissions:{query:async()=>{throw new TypeError('unsupported')}}});
  await checkCapturePermission({});
});

test('revoked permission blocks re-enable but never blocks turning an active device off',async()=>{
  const {toggleCaptureDevice}=await import('../src/host-capture.mjs');
  let calls=0;const manager={toggle:async()=>{calls++;}};
  const browser={permissions:{query:async()=>({state:'denied'})}};
  await assert.rejects(toggleCaptureDevice(manager,'camera',false,browser),/Camera permission denied/);
  await toggleCaptureDevice(manager,'camera',true,browser);
  assert.equal(calls,1);
  await toggleCaptureDevice(manager,'microphone',false,{permissions:{query:async()=>({state:'granted'})}});
  assert.equal(calls,2);
});

test('flipping a disabled camera selects direction without asking for capture',async()=>{
  const {flipCaptureCamera}=await import('../src/host-capture.mjs');
  const calls=[],manager={state:{direction:'front'},flip:async()=>calls.push('flip'),selectDirection:async(...args)=>calls.push(args)};
  const browser={permissions:{query:async()=>({state:'denied'})}};
  await flipCaptureCamera(manager,false,browser);
  assert.deepEqual(calls,[['back',{enableCamera:false}]]);
  await assert.rejects(flipCaptureCamera(manager,true,browser),/Camera permission denied/);
  await flipCaptureCamera(manager,true,{permissions:{query:async()=>({state:'granted'})}});
  assert.equal(calls.at(-1),'flip');
});
