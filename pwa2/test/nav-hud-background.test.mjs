import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const css=readFileSync(new URL('../src/community.css',import.meta.url),'utf8');
const primary=css.match(/\.community-nav\s*\{([^}]+)\}/)?.[1];
const buttons=css.match(/\.community-nav button\s*\{([^}]+)\}/)?.[1];
test('NAV-001 keeps approved purple HUD and legible black labels',()=>{
  assert.match(primary,/background:\s*#b45fff(?:;|\s|$)/i);
  assert.match(css,/\.native-avatar\s*\{[^}]*border:2px solid #b45fff/);
  assert.match(buttons,/color:\s*#000(?:;|\s|$)/);
  const rgb=[0xb4,0x5f,0xff].map(n=>n/255).map(n=>n<=0.04045?n/12.92:((n+0.055)/1.055)**2.4);
  assert.ok((0.2126*rgb[0]+0.7152*rgb[1]+0.0722*rgb[2]+0.05)/0.05>=4.5);
});
