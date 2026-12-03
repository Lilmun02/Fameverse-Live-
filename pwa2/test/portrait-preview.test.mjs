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
test('preview fills the portrait frame using centered live-stage framing without grid overflow',()=>{
  const css=readFileSync(new URL('../src/live-setup.css',import.meta.url),'utf8');
  assert.match(css,/\.fv-camera-preview \{position:relative;width:100%;max-width:360px;aspect-ratio:9 \/ 16/);
  assert.match(css,/\.fv-camera-preview video \{position:absolute;inset:0;[^}]*object-fit:cover;object-position:center/);
  assert.doesNotMatch(css,/\.fv-camera-preview \{height:208px/);
  assert.doesNotMatch(css,/\.fv-camera-preview video \{[^}]*object-fit:contain/);
});
