import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const css=readFileSync(new URL('../src/community.css',import.meta.url),'utf8');
const rule=selector=>css.split(selector+' {')[1]?.split('}')[0];
const color=(value,property)=>value?.match(new RegExp('(?:^|;)\\s*'+property+':\\s*(#[0-9a-f]{6})(?:;|\\s|$)','i'))?.[1];
const lum=hex=>hex.slice(1).match(/../g).map(n=>parseInt(n,16)/255).map(n=>n<=0.04045?n/12.92:((n+0.055)/1.055)**2.4).reduce((sum,n,i)=>sum+n*[0.2126,0.7152,0.0722][i],0);
const ratio=(a,b)=>(Math.max(lum(a),lum(b))+0.05)/(Math.min(lum(a),lum(b))+0.05);
test('DOT-001 HUD uses the existing dark community shell and dark selected surface',()=>{
  const primary=rule('.community-nav'),buttons=rule('.community-nav button'),active=rule('.community-nav button[aria-current="page"]');
  assert.equal(color(primary,'background'),color(rule('.community-app'),'background'));
  assert.equal(color(active,'background'),color(rule('.community-message'),'background'));
  assert.match(buttons,/background:transparent/);
  assert.match(css,/\.native-avatar\s*\{[^}]*border:2px solid #b45fff/);
  assert.ok(ratio(color(buttons,'color'),color(primary,'background'))>=4.5);
  assert.ok(ratio(color(active,'color'),color(active,'background'))>=4.5);
  assert.match(primary,/grid-template-columns: repeat\(4,minmax\(0,1fr\)\)/);
  assert.match(buttons,/min-width:44px;min-height:44px;padding:4px/);
});
