import test from 'node:test';
import assert from 'node:assert/strict';
import {createCohostHost} from '../src/cohost-host.mjs';
import {createCohostGuest} from '../src/cohost-guest.mjs';
const signal=()=>new AbortController().signal;
function fixture({grantFailure=false,activateFailure=false}={}){
  const events=[];const action=name=>async(...args)=>events.push([name,...args]);
  const call={grantPermissions:async(...args)=>{await action('grant')(...args);if(grantFailure)throw Error('denied');},revokePermissions:action('revoke'),camera:{enable:action('camera-on'),disable:action('camera-off')},microphone:{enable:action('mic-on'),disable:action('mic-off')}};
  const data={prepare:async id=>events.push(['prepare',id]),activate:async()=>{events.push(['activate']);if(activateFailure)throw Error('denied');},renew:async()=>events.push(['renew']),clear:async()=>events.push(['clear'])};
  const scheduler={setInterval(fn){this.tick=fn;return 1;},clearInterval(){this.tick=null;}};
  const notify=action('notify');
  return {events,call,data,scheduler,notify};
}
test('host only grants approved guest; unrelated activation cannot alter stage',async()=>{
  const f=fixture();const h=createCohostHost({...f,hostId:'host'});
  await h.approve('guest',signal());
  assert.equal(h.confirm('intruder'),false);assert.equal(h.confirm('guest'),true);assert.equal(h.active,'guest');
  await assert.rejects(h.approve('other',signal()),/unavailable/);
  await h.end();assert.equal(h.active,null);assert.deepEqual(f.events.map(e=>e[0]),['prepare','grant','notify','revoke','clear','notify']);
});
test('grant failure clears prepared authorization and revokes partial grants',async()=>{
  const f=fixture({grantFailure:true});const h=createCohostHost({...f,hostId:'host'});
  await assert.rejects(h.approve('guest',signal()),/denied/);assert.equal(h.active,null);assert.equal(h.pending,null);
  assert.deepEqual(f.events.map(e=>e[0]),['prepare','grant','revoke','clear']);
});
test('guest requires deliberate consent and exact authenticated host identity',async()=>{
  const f=fixture();const g=createCohostGuest({...f,hostId:'host',userId:'guest'});
  assert.equal(await g.accept('host','guest',signal()),false);g.consent();
  assert.equal(await g.accept('intruder','guest',signal()),false);assert.equal(await g.accept('host','other',signal()),false);
  assert.equal(f.events.length,0);assert.equal(await g.accept('host','guest',signal()),true);
  assert.equal(g.active,true);assert.deepEqual(f.events.map(e=>e[0]),['camera-on','mic-on','activate','notify']);
  await g.leave();assert.equal(g.active,false);assert.equal(f.scheduler.tick,null);
  assert.deepEqual(f.events.slice(-4).map(e=>e[0]),['camera-off','mic-off','clear','notify']);
});
test('activation failure disables media and clears authorization',async()=>{
  const f=fixture({activateFailure:true});const g=createCohostGuest({...f,hostId:'host',userId:'guest'});g.consent();
  await assert.rejects(g.accept('host','guest',signal()),/denied/);assert.equal(g.active,false);
  assert.deepEqual(f.events.map(e=>e[0]),['camera-on','mic-on','activate','camera-off','mic-off','clear','notify']);
});
