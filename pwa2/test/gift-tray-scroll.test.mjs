import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {liveKeyboardOffset} from '../src/live-keyboard.mjs';
const read=file=>readFileSync(new URL('../src/'+file,import.meta.url),'utf8');
test('gift grid scrolls independently of the close, quantity and send controls',()=>{
  const s=read('live-gifts.jsx');
  const header=s.indexOf('<header>'),scroll=s.indexOf('className="fv-gift-scroll"'),grid=s.indexOf('className="fv-gift-grid"'),footer=s.indexOf('className="fv-gift-footer"'),quantity=s.indexOf('aria-label="Gift quantity"'),send=s.indexOf('className="fv-gift-send"');
  assert.ok(header>=0&&header<scroll&&scroll<grid&&grid<footer&&footer<quantity&&quantity<send);
  assert.match(s,/className="fv-gift-action-row"/);
  assert.match(s,/className="fv-selected-gift"/);
  assert.match(s,/giftTotal\(gift\?\.cost,amount\)/);
  assert.match(s,/spendable<total/);
  const css=read('live-gifts.css');
  assert.match(css,/\.fv-live-gift-sheet \{[^}]*display:flex;flex-direction:column;overflow:hidden/);
  assert.match(css,/\.fv-gift-scroll\{[^}]*overflow:auto/);
  assert.match(css,/\.fv-gift-footer\{flex:0 0 auto/);
});
test('gift quantity input uses the same measured keyboard offset as comments',()=>{
  assert.match(read('use-live-keyboard.jsx'),/\.fv-live-chat input,\.fv-gift-quantity input/);
  assert.match(read('live-gifts.css'),/inset:auto 0 var\(--fv-live-keyboard-offset,0px\)/);
  assert.equal(liveKeyboardOffset(844,0,544,true),300);
  assert.equal(liveKeyboardOffset(844,0,844,true),0);
});
