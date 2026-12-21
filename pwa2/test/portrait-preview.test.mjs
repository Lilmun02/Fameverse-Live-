import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createLocalCameraPreview} from '../src/local-camera-preview.mjs';
test('preview prefers portrait front camera without accessing microphone',async()=>{
  let constraints,received,stopped=0;
  const stream={getTracks:()=>[{stop:()=>stopped++}]};
  const preview=createLocalCameraPreview({getMedia:async value=>{constraints=value;return stream;},onStream:value=>{received=value;},onError:error=>{throw error;}});
  await preview.start();
  assert.deepEqual(constraints,{video:{facingMode:{ideal:'user'},width:{ideal:720},height:{ideal:1280},aspectRatio:{ideal:9/16}},audio:false});
  assert.equal(received,stream);
  preview.dispose();assert.equal(stopped,1);
});
test('live video fills the frame without restoring a separate setup preview',()=>{
  const live=readFileSync(new URL('../src/viewer-live.css',import.meta.url),'utf8');
  const setup=readFileSync(new URL('../src/live-setup.css',import.meta.url),'utf8');
  assert.match(live,/object-fit:cover;object-position:center/);
  assert.doesNotMatch(setup,/fv-camera-preview/);
});
