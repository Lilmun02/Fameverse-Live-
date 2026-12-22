import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8');
const shell=read('community.jsx'),css=read('community.css');
test('native shell does not insert a website masthead over individual screens',()=>{
  assert.doesNotMatch(shell,/<header className="community-header"/);
  assert.doesNotMatch(css,/\.community-header/);
  assert.doesNotMatch(shell,/HomeTopBar|LIVE \+ STORIES/);
});
test('home uses actual creator and room data with native labels',()=>{
  assert.match(shell,/room\.host\.avatar/);
  assert.match(shell,/Next live/);
  assert.match(shell,/data\.rooms\(signal\)/);
  assert.match(shell,/data\.discoverCreators\('',signal\)/);
  assert.match(shell,/<DataPanel key=\{storyRevision\} load=\{data\.stories\}/);
  assert.match(shell,/<StoryComposer data=\{data\}/);
  assert.match(shell,/setStoryRevision\(n=>n\+1\)/);
  assert.match(shell,/aria-label="Stories"[\s\S]*For You','Following/);
  assert.match(shell,/onWatch\(room,ranked\)/);
  assert.match(css,/scroll-snap-type:y mandatory/);
  assert.doesNotMatch(shell,/Story Feed|Creators to know/);
});
test('settings, inbox and selected profiles are independent detail routes',()=>{
  assert.match(shell,/const detail=Boolean\(selected\)\|\|tab==='settings'\|\|tab==='inbox'/);
  assert.match(shell,/\{!detail&&<nav/);
  assert.match(css,/\.community-main\.community-detail/);
});
test('Studio navigation keeps all four routes and highlights the active tab',()=>{
  assert.match(shell,/\['home','Home'\],\['discover','Discover'\],\['live','Live'\],\['profile','Profile'\]/);
  assert.match(shell,/className="native-nav-indicator"/);
  assert.match(css,/button\[aria-current="page"\].*background:#dfe6d8/);
});
