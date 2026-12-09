import test from 'node:test';
import assert from 'node:assert/strict';
import {createLiveTransitionGate} from '../src/live-transition-gate.mjs';
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
const tick=()=>new Promise(resolve=>setImmediate(resolve));
test('immediate StrictMode teardown never launches the abandoned session',async()=>{
 const gate=createLiveTransitionGate(),events=[];
 const release=gate.enter({start:()=>events.push('old start'),stop:()=>events.push('old stop')});
 release();const finish=gate.enter({start:()=>events.push('new start'),stop:()=>events.push('new stop')});
 await tick();assert.deepEqual(events,['new start']);await finish();assert.deepEqual(events,['new start','new stop']);
});
test('replacement waits until previous transport has fully released',async()=>{
 const gate=createLiveTransitionGate(),events=[],old=deferred(),closing=deferred();
 const release=gate.enter({start:()=>{events.push('start');return old.promise;},stop:()=>{events.push('stop');old.resolve();return closing.promise;}});
 await tick();release();const finish=gate.enter({start:()=>events.push('replacement'),stop:()=>events.push('replacement stop')});
 await tick();assert.deepEqual(events,['start','stop']);closing.resolve();await tick();
 assert.deepEqual(events,['start','stop','replacement']);await finish();
});
test('cleanup failure blocks replacement and does not silently reopen the call',async()=>{
 const gate=createLiveTransitionGate(),events=[];
 const release=gate.enter({start:()=>events.push('start'),stop:()=>{throw Error('cleanup failed');}});
 await tick();await assert.rejects(release(),/cleanup failed/);
 const finish=gate.enter({start:()=>assert.fail('unsafe replacement'),stop:()=>{},onBlocked:e=>events.push(e.message)});
 await tick();assert.deepEqual(events,['start','cleanup failed']);await assert.rejects(finish(),/cleanup failed/);
});
