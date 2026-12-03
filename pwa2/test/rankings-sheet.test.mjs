import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8');
const sheet=read('rankings-sheet.jsx'), community=read('community.jsx'), css=read('rankings.css');
test('Discover opens and closes the actual rankings sheet',()=>{
  assert.match(community,/import \{ RankingsSheet \}/);
  assert.match(community,/onClick=\{\(\)=>setRanksOpen\(true\)\}>Ranks/);
  assert.match(community,/ranksOpen&&<RankingsSheet data=\{data\} onClose=\{\(\)=>setRanksOpen\(false\)\}/);
  assert.match(sheet,/showModal\(\)/);
});
test('ranking tabs use approved labels and fetch server results',()=>{
  for(const pair of ["['creators','Creators']","['pulse','Pulse']","['taps','Taps']","['daily','Daily']","['weekly','Weekly']"])assert.ok(sheet.includes(pair));
  assert.match(sheet,/data\.rankings\(category,period,controller\.signal\)/);
  assert.doesNotMatch(sheet,/Fameboard|followers/);
});
test('rollover and selection changes invalidate stale results',()=>{
  assert.match(sheet,/nextRankingReset\(period,now\)/);
  assert.match(sheet,/category\+':'\+period\+':'\+reset\+':'\+revision/);
  assert.match(sheet,/state\?\.key===key\?state:null/);
  assert.match(sheet,/controller\.abort\(\)/);
  assert.match(sheet,/clearInterval\(timer\)/);
  assert.match(sheet,/visibilitychange/);
});
test('ranking presentation does not fabricate empty placements',()=>{
  assert.match(sheet,/!current\.rows\.length/);
  assert.match(sheet,/entry\.rank===1/);
  assert.match(sheet,/entry\.rank===2\|\|entry\.rank===3/);
  assert.match(sheet,/entry\.rank>3/);
  assert.match(css,/88dvh/);
});
