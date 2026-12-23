import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source=path=>readFileSync(new URL('../src/'+path,import.meta.url),'utf8');
test('gift media has a bounded contain box that beats stage video styles in either import order',()=>{
  const css=source('live-gifts.css');
  const media=css.match(/\.fv-live-canvas\s+\.fv-live-gift-playback\s*>\s*video\s*\{([^}]+)\}/)?.[1];
  assert.ok(media,'explicit child selector must outrank generic stage video');
  for(const property of [/object-fit:\s*contain/,/min-height:\s*0/,/max-height:\s*100%/,/background:\s*transparent/])assert.match(media,property);
  const container=css.match(/\.fv-live-gift-playback\s*\{([^}]+)\}/)?.[1];
  for(const property of [/grid-template-rows:\s*auto minmax\(0,1fr\)/,/background:\s*transparent/,/text-decoration:\s*none/])assert.match(container,property);
  assert.match(css,/\.fv-gift-grid button[^{}]*\{[^}]*text-decoration:\s*none/);
});
test('same gift renderer is used by host, viewer and viewer co-host without changing audio/sender path',()=>{
  for(const file of ['host-live.jsx','viewer-live.jsx'])assert.match(source(file),/<LiveGifts\b/);
  const jsx=source('live-gifts.jsx');
  assert.match(jsx,/current\.sender\} sent \{current\.gift\.label/);
  const video=jsx.match(/<video ref=\{video\}[^>]*>/)?.[0];
  assert.match(video,/autoPlay playsInline/);
  assert.doesNotMatch(video,/\b(?:muted|loop)\b/);
});
