import test from 'node:test';
import assert from 'node:assert/strict';
import {presentConfirmedGift} from '../src/confirmed-gift.mjs';

function fixture(){
  const controller=new AbortController(),local=[],sent=[];
  const options={signal:controller.signal,event:{id:'receipt',quantity:2},fallback:'Room name',
    profile:async()=>({name:'Creator'}),timeout:15,
    enqueue:p=>local.push(p),broadcast:p=>sent.push(p)};
  return {controller,local,sent,options};
}

test('local playback and broadcast carry the same identity and quantity',async()=>{
  const {options,local,sent}=fixture();
  await presentConfirmedGift(options);
  assert.deepEqual(local,[{id:'receipt',quantity:2,sender:'Creator'}]);
  assert.deepEqual(sent,local);
});

test('late profile cannot stall or replay a confirmed gift',async()=>{
  const {options,local,sent}=fixture();
  let resolve;
  const pending=new Promise(done=>{resolve=done});
  await presentConfirmedGift({...options,profile:()=>pending});
  resolve({name:'Late'});
  await Promise.resolve();
  assert.equal(local.length,1);
  assert.equal(local[0].sender,'Room name');
  assert.deepEqual(sent,local);
});

test('leaving during lookup suppresses both delivery paths',async()=>{
  const {options,controller,local,sent}=fixture();
  const delivery=presentConfirmedGift({...options,profile:()=>new Promise(()=>{})});
  controller.abort();
  await delivery;
  assert.deepEqual([local,sent],[[],[]]);
});

test('profile and channel failures leave exactly one local playback',async()=>{
  const {options,local}=fixture();
  let calls=0;
  await presentConfirmedGift({...options,profile(){throw Error('offline')},
    broadcast(){calls++;throw Error('disconnected')}});
  assert.equal(calls,1);
  assert.equal(local.length,1);
  assert.equal(local[0].sender,'Room name');
});
