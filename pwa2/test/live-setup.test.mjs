import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalCameraPreview} from '../src/local-camera-preview.mjs';
import {readFileSync} from 'node:fs';
test('camera preview is opt-in, video only, and stops on dispose',async()=>{
  let stops=0,requests=0,shown=0;
  const stream={getTracks:()=>[{stop:()=>stops++}]};
  const preview=createLocalCameraPreview({getMedia:async constraints=>{requests++;assert.equal(constraints.audio,false);assert.equal(constraints.video.facingMode.ideal,'user');return stream;},onStream:value=>{assert.equal(value,stream);shown++;},onError:()=>assert.fail('camera error')});
  assert.equal(requests,0);await preview.start();await preview.start();assert.equal(requests,1);assert.equal(shown,1);
  preview.dispose();preview.dispose();assert.equal(stops,1);
});
test('camera stream resolved after leaving is stopped, never shown',async()=>{
  let resolve,stops=0;
  const preview=createLocalCameraPreview({getMedia:()=>new Promise(r=>{resolve=r;}),onStream:()=>assert.fail('late camera'),onError:()=>assert.fail('late error')});
  const start=preview.start();preview.dispose();resolve({getTracks:()=>[{stop:()=>stops++}]});await start;assert.equal(stops,1);
});
test('native setup uses real policy gate and draft save',()=>{
  const source=readFileSync(new URL('../src/live-setup.jsx',import.meta.url),'utf8');
  assert.match(source,/data\.policy\(controller\.signal\)/);
  assert.match(source,/policy!=='accepted'/);
  assert.match(source,/data\.saveLiveDraft\(draft,controller\.signal\)/);
  assert.doesNotMatch(source,/getUserMedia|createLocalCameraPreview|Preview camera/);
});
