import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {verifyLive} from '../scripts/verify-approved-live.mjs';

test('approved Live passes and camera, layout and HUD edits fail closed',()=>{
  verifyLive();
  for(const target of ['host-capture.mjs','viewer-live.css','live-header.jsx','live-action-buttons.jsx']){
    assert.throws(()=>verifyLive(file=>file===target?'modified':readFileSync(new URL('../src/'+file,import.meta.url))),
      error=>error.message.includes('CEO authorization') && error.message.endsWith(target));
  }
});
