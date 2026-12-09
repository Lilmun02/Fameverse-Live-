import test from 'node:test';
import assert from 'node:assert/strict';
import {viewerRosterIds,normalizeViewerActivity} from '../src/live-activity-roster.mjs';
test('viewer roster excludes host, deduplicates and caps requested identities',()=>{
  assert.deepEqual(viewerRosterIds([{userId:'host'},{userId:'b'},{userId:'b'},{userId:'a'},{}],'host'),['a','b']);
  assert.equal(viewerRosterIds(Array.from({length:300},(_,i)=>({userId:String(i)})),'host').length,200);
});
test('activity displays only verified current roster identities and valid server counts',()=>{
  const rows=[{user_id:'a',display_name:'Real A',room_fame_taps:'7'},{user_id:'a',display_name:'Duplicate',room_fame_taps:100},{user_id:'outsider',display_name:'Outside',room_fame_taps:999},{user_id:'b',username:'B',room_fame_taps:0},{user_id:'c',display_name:'Invalid',room_fame_taps:-1}];
  assert.deepEqual(normalizeViewerActivity(rows,['a','b','c']),[{id:'a',name:'Real A',taps:7},{id:'b',name:'B',taps:0}]);
  assert.throws(()=>normalizeViewerActivity(null,['a']));
});
