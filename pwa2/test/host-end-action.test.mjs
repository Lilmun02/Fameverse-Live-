import test from 'node:test';
import assert from 'node:assert/strict';
import {createHostEndAction} from '../src/host-end-action.mjs';
import {readFileSync} from 'node:fs';

test('rapid end confirmations share one cleanup and do not repeat transport stop',async()=>{
  const action=createHostEndAction(),events=[];
  let release;
  const cohost=new Promise(resolve=>{release=resolve;});
  const task=async()=>{events.push('cohost');await cohost;events.push('stop');};
  const first=action.run(task),second=action.run(task);
  assert.equal(first,second);
  assert.equal(action.busy(),true);
  await Promise.resolve();
  assert.deepEqual(events,['cohost']);
  release();await Promise.all([first,second]);
  assert.deepEqual(events,['cohost','stop']);
  assert.equal(action.busy(),false);
});
test('failed cleanup does not falsely finish and an explicit retry can proceed',async()=>{
  const action=createHostEndAction();
  await assert.rejects(action.run(async()=>{throw Error('cleanup');}),/cleanup/);
  assert.equal(action.busy(),false);
  assert.equal(await action.run(async()=>true),true);
});
test('host confirmation uses the cleanup gate and disables cancel while preparing',()=>{
  const source=readFileSync(new URL('../src/host-live.jsx',import.meta.url),'utf8');
  assert.match(source,/endAction.current.run\(async\(\)=>\{await cohost.dispose\(\);await onEnd\(count\);\}\)/);
  assert.match(source,/disabled=\{ending\|\|endPreparing\} onClick=\{\(\)=>setConfirm\(false\)\}/);
  assert.match(source,/Could not finish live. Retry ending the live/);
});
