import test from 'node:test';
import assert from 'node:assert/strict';
import {watchGiftPlayback, advanceGiftPlayback} from '../src/live-gift-playback.mjs';

test('playing media is not cut off at 15 seconds, but stalled media is released', (t) => {
  t.mock.timers.enable({apis:['setTimeout']});
  const video = new EventTarget();
  video.currentTime = 0;
  let expired = 0;
  const stop = watchGiftPlayback(video, () => expired++);
  for (let second = 1; second <= 25; second++) {
    t.mock.timers.tick(1000);
    video.currentTime = second;
    video.dispatchEvent(new Event('timeupdate'));
  }
  assert.equal(expired, 0);
  t.mock.timers.tick(14999);
  assert.equal(expired, 0);
  t.mock.timers.tick(1);
  assert.equal(expired, 1);
  stop();
});

test('late completion cannot skip the next gift; static gifts advance once', (t) => {
  t.mock.timers.enable({apis:['setTimeout']});
  let queue = [{id:'first'}, {id:'second'}];
  const stop = watchGiftPlayback(null, () => {queue = advanceGiftPlayback(queue, 'first');});
  t.mock.timers.tick(1999);
  assert.equal(queue.length, 2);
  t.mock.timers.tick(1);
  assert.deepEqual(queue, [{id:'second'}]);
  assert.equal(advanceGiftPlayback(queue, 'first'), queue);
  stop();
});

test('unique receipt queue never evicts IDs or discards accepted queued gifts', async () => {
  const {acceptGiftReceipt}=await import('../src/live-gift-playback.mjs');
  const seen=new Set();
  const queue=[];
  for(let i=0;i<550;i++){
    const event={id:'receipt-'+i};
    if(acceptGiftReceipt(seen,event))queue.push(event);
  }
  assert.equal(queue.length,550);
  assert.equal(acceptGiftReceipt(seen,{id:'receipt-0'}),false);
  assert.equal(acceptGiftReceipt(seen,{id:'receipt-549'}),false);
  assert.equal(acceptGiftReceipt(seen,{}),false);
});
