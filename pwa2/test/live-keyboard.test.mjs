import test from 'node:test';
import assert from 'node:assert/strict';
import {liveKeyboardOffset} from '../src/live-keyboard.mjs';

test('keyboard occlusion raises controls without changing the stage',()=>{
  assert.equal(liveKeyboardOffset(844,0,500,true),344);
  assert.equal(liveKeyboardOffset(844,20,480,true),344);
  assert.equal(liveKeyboardOffset(500,0,500,true),0);
  assert.equal(liveKeyboardOffset(844,0,844,true),0);
  assert.equal(liveKeyboardOffset(844,0,500,false),0);
});

test('invalid viewport measurements never move controls',()=>{
  assert.equal(liveKeyboardOffset(NaN,0,500,true),0);
  assert.equal(liveKeyboardOffset(844,0,-1,true),0);
  assert.equal(liveKeyboardOffset(844,Infinity,500,true),0);
});
