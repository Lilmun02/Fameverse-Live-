import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {swipeDirection,liveLaneIds,adjacentLiveRoom,homeLiveRooms} from '../src/live-feed.mjs';
const room=(id,host=id)=>({id,host:{id:host}});
test('vertical swipe differs from tap and horizontal gestures',()=>{
  assert.equal(swipeDirection({x:0,y:100},{x:8,y:0}),1);
  assert.equal(swipeDirection({x:0,y:0},{x:5,y:100}),-1);
  assert.equal(swipeDirection({x:0,y:0},{x:100,y:80}),0);
  assert.equal(swipeDirection({x:0,y:0},{x:3,y:5}),0);
  assert.equal(swipeDirection(null,{x:0,y:100}),0);
});
test('lane navigation skips ended rooms, own stream and duplicates, never wraps',()=>{
  const lane=liveLaneIds([room('a'),room('b'),room('b'),room('own','me'),room('c')],'me');
  assert.deepEqual(lane,['a','b','c']);
  const args={lane,currentId:'a',direction:1,activeRooms:[room('c'),room('a'),room('unrelated')],userId:'me'};
  assert.equal(adjacentLiveRoom(args).id,'c');
  assert.equal(adjacentLiveRoom({...args,currentId:'c'}),null);
  assert.equal(adjacentLiveRoom({...args,currentId:'c',direction:-1}).id,'a');
});
test('viewer switching disposes old call and protects co-host activity and chat controls',()=>{
  const source=readFileSync(new URL('../src/viewer-live.jsx',import.meta.url),'utf8');
  const shell=readFileSync(new URL('../src/community.jsx',import.meta.url),'utf8');
  assert.match(source,/cohost.ownActive\|\|cohost.exchange\|\|cohost.invite\|\|cohost.busy\|\|menu/);
  assert.match(source,/await beforeSwitch\(\);[\s\S]*?await transport.dispose\(\);[\s\S]*?onSwitch\(next\)/);
  assert.match(source,/className="fv-live-tap-stage"[^\n]*onTouchEnd=\{endGesture\}/);
  assert.match(shell,/onWatch=\{room=>watch\(room\)\}/);
  assert.match(shell,/resolveNext=\{liveLane.length>1\?resolveNext:undefined\}/);
});
test('Home deduplicates rooms, skips self and restricts Following to followed hosts',()=>{
  const options={rooms:[room('self'),room('a'),room('b'),room('b')],userId:'self',creators:[],following:new Set(['b'])};
  assert.deepEqual(homeLiveRooms({...options,feed:'For You'}).map(r=>r.id),['b','a']);
  assert.deepEqual(homeLiveRooms({...options,feed:'Following'}).map(r=>r.id),['b']);
});

test('Discover omits the current host, malformed rooms and duplicate join targets in service order',async()=>{
  const {discoverRooms}=await import('../src/live-feed.mjs');
  const rooms=[room('b'),room('mine','owner'),null,room('a'),room('b'),room('invalid','')];
  assert.deepEqual(discoverRooms(rooms,'owner'),[room('b'),room('a')]);
  assert.equal(rooms.length,6);
});
