import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const file=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8');

test('host and viewer preserve identity, with viewer-only interactive split stats',()=>{
  const host=file('host-live.jsx'),viewer=file('viewer-live.jsx'),header=file('live-header.jsx');
  assert.match(host,/<LiveHeader\s+host=\{room\.host\}[^\n]*exitLabel="End live"/);
  assert.match(viewer,/<LiveHeader\s+host=\{room\.host\}[^\n]*exitLabel="Leave live"/);
  assert.match(viewer,/follow=\{follow\}/);
  assert.match(host,/onExit=\{\(\)=>setConfirm\(true\)\}/);
  assert.match(viewer,/onExit=\{leave\}/);
  assert.match(header,/Number\.isSafeInteger\(value\)/);
  assert.match(viewer,/follow=\{follow\} viewer/);
  assert.doesNotMatch(host,/exitLabel="End live"[^\n]*\bviewer\b/);
  assert.match(header,/following!==null/);
  assert.match(header,/onClick=\{follow\.toggle\}/);
  assert.match(header,/♥ \{fameTaps\}/);
});

test('identity truncates without hiding exit or stretching the camera fallback',()=>{
  const css=file('viewer-live.css'),hostCss=file('host-live.css');
  assert.match(css,/\.fv-live-identity strong \{[^}]*min-width:0;[^}]*text-overflow:ellipsis/);
  assert.match(css,/\.fv-live-exit \{[^}]*flex:0 0 36px/);
  assert.match(css,/\.fv-live-avatar \{[^}]*flex:0 0 30px/);
  assert.match(hostCss,/\.fv-host-fallback \{position:absolute;inset:0;width:100%;height:100%;object-fit:cover/);
});

test('heart is below the creator name inside the bubble and viewers have an icon',()=>{
  const header=file('live-header.jsx');
  assert.match(header,/<div className="fv-live-identity-copy">[\s\S]*?<strong[\s\S]*?<span className="fv-live-hearts"/);
  assert.match(header,/function HumanIcon/);
  assert.doesNotMatch(header,/M2 12s3\.5/);
  assert.match(header,/fv-live-counter-divider/);
  assert.match(header,/displayCount\(count\),fameTaps=displayCount\(taps\)/);
  assert.match(header,/viewer&&<dialog/);
  assert.match(header,/page==='taps'\?fameTaps:viewers/);
  assert.match(header,/openPage\('taps',event\)/);
  assert.match(header,/openPage\('viewers',event\)/);
  assert.match(file('viewer-live.css'),/\.fv-live-counter-panel \{position:fixed;inset:0 0 0 auto/);
});
