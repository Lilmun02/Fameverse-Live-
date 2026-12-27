import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const host=readFileSync(new URL('../src/host-live.jsx',import.meta.url),'utf8');
test('camera flip displays the existing profile fallback without changing the live layout',()=>{
  assert.match(host,/if\(isFlip\)setFlipping\(true\)/);
  assert.match(host,/finally\{if\(isFlip\)setFlipping\(false\)/);
  assert.match(host,/show=\{cameraOn&&!flipping\}/);
  assert.match(host,/element\.srcObject=stream/);
  assert.match(host,/<video ref=\{video\} muted autoPlay playsInline/);
  assert.match(host,/fv-host-fallback/);
  assert.match(host,/flipCaptureCamera\(call\.camera,!camera\.isMute,navigator,\(\)=>call\.camera\.flip\(\)\),true/);
});
