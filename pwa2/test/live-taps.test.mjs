import test from 'node:test';
import assert from 'node:assert/strict';
import {createTapQueue,normalizeTapReceipt} from '../src/live-taps.mjs';
test('taps batch relative timestamps and preserve exact ID on retry',async()=>{
  const submitted=[],totals=[];let time=100,attempt=0;
  const queue=createTapQueue({now:()=>time,makeId:()=>'abc',onTotal:n=>totals.push(n),submit:async batch=>{submitted.push(batch);if(++attempt===1)throw Error('network');return {total:25,classification:'eligible'};}});
  queue.tap();time=135;queue.tap();await queue.flush();await queue.flush();
  assert.deepEqual(submitted,[{id:'tap-abc',times:[0,35]},{id:'tap-abc',times:[0,35]}]);assert.deepEqual(totals,[25]);
});
test('one batch has no more than 100 real taps',async()=>{
  const batches=[];let id=0,t=0;const queue=createTapQueue({now:()=>++t,makeId:()=>String(++id),onTotal:()=>{},submit:async b=>{batches.push(b);return {total:10,classification:'eligible'};}});
  for(let i=0;i<105;i++)queue.tap();await queue.flush();await queue.close();
  assert.deepEqual(batches.map(b=>b.times.length),[100,5]);assert.equal(queue.tap(),false);
});
test('tap count is never derived from local activity or an invalid response',()=>{
  assert.deepEqual(normalizeTapReceipt([{total_raw_taps:12,classification:'eligible'}]),{total:12,classification:'eligible'});
  for(const row of [{},{total_raw_taps:-1,classification:'eligible'},{total_raw_taps:3}])assert.throws(()=>normalizeTapReceipt(row));
});

test('ended-room closure discards pending taps and never retries or starts another write',async()=>{
  const submitted=[],totals=[];let finish;
  const queue=createTapQueue({now:()=>1,makeId:()=>String(submitted.length),onTotal:n=>totals.push(n),
    submit:batch=>{submitted.push(batch);return submitted.length===1?new Promise(resolve=>{finish=resolve;}):Promise.resolve({total:2,classification:'eligible'});}});
  queue.tap();const flushing=queue.flush();
  queue.tap();
  const closed=queue.close({discardPending:true});
  finish({total:1,classification:'eligible'});
  await flushing;await closed;await queue.flush();
  assert.equal(submitted.length,1);
  assert.deepEqual(totals,[]);
  assert.equal(queue.tap(),false);
});
