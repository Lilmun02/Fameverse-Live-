import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {giftPack,unpackAlpha} from '../src/gift-pack.mjs';

test('eight distinct gift animations, thumbnails and fallback clips match the pack',()=>{
  assert.deepEqual(giftPack.map(g=>g.cost),[50,50,50,100,200,300,400,500]);
  assert.equal(new Set(giftPack.map(g=>g.id)).size,8);
  for(const gift of giftPack){
    const bytes=path=>readFileSync(new URL('../public'+path,import.meta.url));
    assert.equal(bytes(gift.thumbnail).toString('ascii',8,12),'WEBP');
    assert.equal(bytes(gift.video).toString('hex',0,4),'1a45dfa3');
    assert.equal(bytes(gift.fallback).toString('ascii',4,8),'ftyp');
  }
});
test('matte fallback restores independent alpha on every row',()=>{
  const frame=new Uint8ClampedArray([1,2,3,255,0,0,0,255,4,5,6,255,128,128,128,255]);
  unpackAlpha(frame,1,2);
  assert.deepEqual([...frame.slice(0,4)],[1,2,3,0]);
  assert.deepEqual([...frame.slice(8,12)],[4,5,6,128]);
});

import {legacySources,playbackMedia} from '../src/gift-pack.mjs';
test('legacy mattes apply only to the matching catalog identity and original source',()=>{
  assert.equal(Object.keys(legacySources).length,4);
  for(const [id,video] of Object.entries(legacySources)){
    const art=playbackMedia({id,video});
    assert.equal(art.portrait,true);
    assert.equal(readFileSync(new URL('../public'+art.fallback,import.meta.url)).toString('ascii',4,8),'ftyp');
    assert.equal(playbackMedia({id,video:video+'-changed'}),null);
  }
});
