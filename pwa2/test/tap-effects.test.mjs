import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8');

test('tap feedback is viewer-only and only follows an accepted local queue tap',()=>{
  assert.match(read('viewer-live.jsx'),/if\(tap\(\)\)showEffect\(event\)/);
  assert.doesNotMatch(read('host-live.jsx'),/TapEffects/);
  const effect=read('tap-effects.jsx');
  assert.match(effect,/data-tap-symbol="heart">♥/);
  assert.match(effect,/data-tap-symbol="F">F/);
  assert.doesNotMatch(effect,/🔥|flame|fire|recordLiveTaps|setTotal/);
  assert.match(effect,/previous\.slice\(-11\)/);
  assert.match(effect,/onAnimationEnd/);
  assert.match(read('tap-effects.css'),/pointer-events:none/);
});
