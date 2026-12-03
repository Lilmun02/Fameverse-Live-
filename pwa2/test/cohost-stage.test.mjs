import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../src/cohost-stage.jsx',import.meta.url),'utf8');
const css=readFileSync(new URL('../src/cohost-stage.css',import.meta.url),'utf8');
test('approved A/B stage keeps solo full canvas and only exact co-host participants',()=>{
  assert.match(source,/if\(!activeId\|\|activeId===hostId\)return children/);
  assert.match(source,/participants\.find\(p=>p\.userId===hostId\)/);
  assert.match(source,/participants\.find\(p=>p\.userId===activeId\)/);
  assert.match(source,/if\(!host\|\|!guest\)return children/);
  assert.match(css,/grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(css,/\.fv-cohost-square \{aspect-ratio:1/);
});
test('gift coins require verified numeric receipt; purple stone bottom-right',()=>{
  assert.match(source,/Number\.isSafeInteger\(coins\)&&coins>=0/);
  assert.match(css,/\.fv-cohost-coins \{position:absolute;right:8px;bottom:8px/);
  assert.match(source,/#ad73ff/);
});
