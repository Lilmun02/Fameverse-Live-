import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const file=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8');

test('host and viewer render the same Live identity and stats presentation',()=>{
  const host=file('host-live.jsx'),viewer=file('viewer-live.jsx'),header=file('live-header.jsx');
  assert.match(host,/<LiveHeader\s+[^\n]*host=\{room\.host\}[^\n]*exitLabel="End live"/);
  assert.match(viewer,/<LiveHeader\s+[^\n]*host=\{room\.host\}[^\n]*exitLabel="Leave live"/);
  assert.match(viewer,/follow=\{follow\}/);
  assert.match(host,/onExit=\{\(\)=>setConfirm\(true\)\}/);
  assert.match(viewer,/onExit=\{leave\}/);
  assert.match(header,/Number\.isSafeInteger\(count\)/);
  assert.match(header,/following!==null/);
  assert.match(header,/onClick=\{follow\.toggle\}/);
  assert.match(header,/♥ \{tapValue\}/);
});

test('identity truncates without hiding exit or stretching the camera fallback',()=>{
  const css=file('viewer-live.css'),hostCss=file('host-live.css');
  assert.match(css,/\.fv-live-identity strong \{[^}]*min-width:0;[^}]*text-overflow:ellipsis/);
  assert.match(css,/\.fv-live-exit \{[^}]*flex:0 0 32px/);
  assert.match(css,/\.fv-live-avatar \{[^}]*flex:0 0 26px/);
  assert.match(hostCss,/\.fv-host-fallback \{position:absolute;inset:0;width:100%;height:100%;object-fit:cover/);
});

test('heart is below the creator name inside the bubble and viewers have an icon',()=>{
  const header=file('live-header.jsx');
  assert.match(header,/<div className="fv-live-identity-copy">[\s\S]*?<strong[\s\S]*?<span className="fv-live-hearts"/);
  assert.match(header,/<button type="button" className="fv-live-count" aria-label="Viewers" onClick=.*?setPanel\('viewers'\).*?><svg/);
});

test('FameTaps has a separate chip between Viewers and the exit',()=>{
  const header=file('live-header.jsx');
  assert.match(header,/aria-label="Viewers"[\s\S]*?className="fv-live-taps" aria-label="FameTaps"[\s\S]*?className="fv-live-exit"/);
  assert.match(header,/Number\.isSafeInteger\(taps\)&&taps>=0/);
});

test('switching viewer account or room releases cancelled follow work',()=>{
  const source=file('live-interactions.jsx');
  assert.match(source,/controller\.abort\(\);operation\.current\?\.abort\(\);operation\.current=null;/);
  assert.match(source,/setFollowing\(null\);setBusy\(false\);setError\(''\);/);
  assert.match(source,/finally\{if\(operation\.current===controller\)/);
});

test('oval comment composer and F control share the approved safe-area baseline',()=>{
  const composer=file('live-comments.css'),controls=file('host-live.css');
  for(const source of [composer,controls])assert.match(source,/bottom:calc\(13px \+ env\(safe-area-inset-bottom\) \+ var\(--fv-live-keyboard-offset,0px\)\)/);
  assert.match(composer,/\.fv-live-chat input \{[^}]*border-radius:999px;[^}]*height:44px/);
  assert.match(controls,/\.fv-host-menu \{[^}]*width:44px;height:44px/);
});
