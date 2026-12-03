import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const host=readFileSync(new URL('../src/host-live.jsx',import.meta.url),'utf8');
test('camera flip displays the existing profile fallback without changing the live layout',()=>{
  assert.match(host,/if\(isFlip\)setFlipping\(true\)/);
  assert.match(host,/finally\{if\(isFlip\)setFlipping\(false\)/);
  assert.match(host,/camera\.status==='enabled'&&!flipping\?/);
  assert.match(host,/fv-host-fallback/);
  assert.match(host,/call\.camera\.flip\(\),true/);
});
