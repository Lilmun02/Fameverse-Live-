import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8');
test('only accepted local viewer tap triggers bounded purple-heart and F feedback',()=>{
  const viewer=read('viewer-live.jsx'),effect=read('tap-effects.jsx'),css=read('viewer-live.css');
  assert.match(viewer,/if\(tap\(\)\)effects\.emit\(\)/);
  assert.match(viewer,/suppressTap\.current=false;return;\}if\(tap\(\)\)/);
  assert.match(effect,/previous\.slice\(-11\)/);
  assert.match(effect,/onAnimationEnd=\{\(\)=>effects\.remove\(id\)\}/);
  assert.match(effect,/fv-tap-heart">♥/);
  assert.match(effect,/fv-tap-f">F/);
  assert.doesNotMatch(effect,/🔥|flame|fire/i);
  assert.match(css,/\.fv-tap-effects \{[^}]*pointer-events:none/);
  assert.match(css,/\.fv-live-hearts \{[^}]*color:#c98bff/);
});
