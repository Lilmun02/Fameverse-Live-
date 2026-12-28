import test from 'node:test';
import assert from 'node:assert/strict';
import {boundedSettingsRead} from '../src/settings-read.mjs';
test('read deadline rejects even an uncooperative upstream; late responses cannot replace it',async()=>{
  let child,late;
  const pending=boundedSettingsRead(signal=>{child=signal;return new Promise(resolve=>late=resolve);},undefined,15);
  await assert.rejects(pending,/timed out/);
  assert.equal(child.aborted,true);
  late(42);
  assert.equal(await boundedSettingsRead(async()=>0),0);
});
test('cancelled section aborts its read; synchronous failures settle as errors',async()=>{
  const c=new AbortController();
  let child;
  const pending=boundedSettingsRead(signal=>{child=signal;return new Promise(()=>{});},c.signal);
  await Promise.resolve();c.abort();
  await assert.rejects(pending,/cancelled/);
  assert.equal(child.aborted,true);
  await assert.rejects(boundedSettingsRead(()=>{throw Error('offline')}),/offline/);
});
