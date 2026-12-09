import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const file=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8');

test('host and viewer preserve Live identity with role-specific stats',()=>{
  const host=file('host-live.jsx'),viewer=file('viewer-live.jsx'),header=file('live-header.jsx');
  assert.match(host,/<LiveHeader\s+host=\{room\.host\}[^\n]*exitLabel="End live"/);
  assert.match(viewer,/<LiveHeader\s+viewer\s+host=\{room\.host\}[^\n]*exitLabel="Leave live"/);
  assert.match(viewer,/follow=\{follow\}/);
  assert.match(host,/onExit=\{\(\)=>setConfirm\(true\)\}/);
  assert.match(viewer,/onExit=\{leave\}/);
  assert.match(file('live-activity-counter.jsx'),/Number\.isSafeInteger\(count\)/);
  assert.match(header,/following!==null/);
  assert.match(header,/onClick=\{follow\.toggle\}/);
  assert.match(header,/♥ \{taps\?\?'—'\}/);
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
  assert.match(header,/<span className="fv-live-count" aria-label="Viewers"><HumanSymbol/);
});

test('only viewers open two independent activity pages, with the human symbol',()=>{
  const header=file('live-header.jsx'),viewer=file('viewer-live.jsx'),host=file('host-live.jsx'),counter=file('live-activity-counter.jsx'),css=file('viewer-live.css');
  assert.match(viewer,/<LiveHeader viewer host=/);
  assert.doesNotMatch(host,/<LiveHeader viewer/);
  assert.match(header,/viewer\?<LiveActivityCounter count=\{count\} taps=\{taps\}/);
  assert.match(counter,/data-symbol="human"/);
  assert.doesNotMatch(header+counter,/M2 12s3\.5-6\.5|aria-label="Eye"/);
  assert.match(counter,/fv-live-count-divider/);
  assert.match(counter,/formatLiveCount\(page==='taps'\?taps:count\)/);
  assert.match(css,/justify-content:flex-end/);
});
