import test from 'node:test';
import assert from 'node:assert/strict';
import {parseCohostEvent,subscribeCohostEvents,sendCohostEvent} from '../src/cohost-signaling.mjs';
const scope={callCid:'livestream:fv_room',hostId:'host',now:100000};
const event=(type='cohost-approved',actor='host',target='guest')=>({type:'custom',call_cid:scope.callCid,created_at:new Date(scope.now).toISOString(),user:{id:actor},custom:{type,target,exchangeId:'exchange',userId:'host'}});
test('host commands require authenticated host sender, not embedded identity',()=>{
  assert.equal(parseCohostEvent(event(),scope).actor,'host');
  assert.equal(parseCohostEvent(event('cohost-approved','intruder'),scope),null);
  assert.equal(parseCohostEvent(event('cohost-active','guest','host'),scope).actor,'guest');
  assert.equal(parseCohostEvent(event('cohost-active','guest','other'),scope),null);
});
test('cross-room, stale and malformed events rejected',()=>{
  assert.equal(parseCohostEvent({...event(),call_cid:'other'},scope),null);
  assert.equal(parseCohostEvent({...event(),created_at:new Date(0).toISOString()},scope),null);
  assert.equal(parseCohostEvent({...event(),user:null},scope),null);
});
test('subscriber deduplicates and unsubscribes; sender omits client-supplied author',async()=>{
  let callback,seen=[],sent;
  const call={on(type,fn){assert.equal(type,'custom');callback=fn;return ()=>{callback=null;};},sendCustomEvent:async payload=>{sent=payload;}};
  const dispose=subscribeCohostEvents(call,scope,value=>seen.push(value));
  callback(event());callback(event());assert.equal(seen.length,1);dispose();assert.equal(callback,null);
  await sendCohostEvent(call,'cohost-approved','guest','exchange');assert.deepEqual(sent,{type:'cohost-approved',target:'guest',exchangeId:'exchange'});
});
