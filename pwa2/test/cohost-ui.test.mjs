import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8');
test('both live surfaces consume the actual co-host controller and A/B stage',()=>{
  for(const file of ['host-live.jsx','viewer-live.jsx']){
    const source=read(file);
    assert.match(source,/useCohost\(\{call,client,room,user,data,participants\}\)/);
    assert.match(source,/<CohostStage activeId=\{cohost.activeId\}/);
    assert.match(source,/<LiveActionButtons/);
    assert.match(read('live-action-buttons.jsx'),/className="fv-host-menu"/);
    assert.match(source,/await cohost.dispose\(\)/);
  }
  assert.match(read('host-live.jsx'),/<HostCohostMenu cohost=\{cohost\}/);
  assert.match(read('viewer-live.jsx'),/<ViewerCohostMenu cohost=\{cohost\}/);
  assert.doesNotMatch(read('native-settings.jsx'),/LivePreferences|Live preferences/);
});
test('co-host menu actions are connected to real request and approval methods',()=>{
  const menu=read('cohost-menu.jsx');
  for(const action of ['request','approve','decline','invite','acceptInvite','declineInvite','end'])assert.ok(menu.includes("invoke('"+action+"'"));
  assert.match(read('use-cohost.jsx'),/createCohostController\(/);
  assert.match(read('use-cohost.jsx'),/repository.coins\(state.activeId,abort.signal\)/);
});
