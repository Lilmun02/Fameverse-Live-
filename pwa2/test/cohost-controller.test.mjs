import test from 'node:test';
import assert from 'node:assert/strict';
import {createCohostController} from '../src/cohost-controller.mjs';
const host='host',guest='guest',room={id:'room',host:{id:host}};
const flush=async()=>{for(let i=0;i<12;i++)await new Promise(resolve=>setImmediate(resolve));};
function setup(){
  const listeners=new Map(),events=[],snapshots={},errors=[];
  let sequence=0;
  const participants=()=>[{userId:host},{userId:guest}];
  function build(userId){
    const record=name=>async()=>{events.push([userId,name]);};
    const call={on(type,fn){assert.equal(type,'custom');listeners.set(userId,fn);return ()=>listeners.delete(userId);},
      async sendCustomEvent(custom){for(const listener of listeners.values())listener({type:'custom',call_cid:'livestream:fv_room',created_at:new Date().toISOString(),user:{id:userId},custom});},
      grantPermissions:record('grant'),revokePermissions:record('revoke'),camera:{enable:record('camera-on'),disable:record('camera-off')},microphone:{enable:record('mic-on'),disable:record('mic-off')}};
    const data={prepare:record('prepare'),activate:record('activate'),renew:record('renew'),clear:record('clear')};
    const scheduler={setInterval(){return 1;},clearInterval(){}};
    return createCohostController({call,room,userId,data,policy:async()=> 'accepted',participants,scheduler,makeId:()=>String(++sequence),onChange:s=>{snapshots[userId]=s;},onError:e=>errors.push(e)});
  }
  const h=build(host),g=build(guest);h.start();g.start();
  return {h,g,events,snapshots,errors};
}
test('guest request, host approval, media activation and host end',async()=>{
  const f=setup();await flush();await f.g.request();await flush();
  assert.equal(f.snapshots.host.requests[0].id,guest);
  assert.equal(f.events.length,0);
  await f.h.approve(guest);await flush();
  assert.equal(f.snapshots.host.activeId,guest);
  assert.equal(f.snapshots.guest.ownActive,true);
  assert.deepEqual(f.events.map(e=>e[1]),['prepare','grant','camera-on','mic-on','activate']);
  await f.h.end();await flush();
  assert.equal(f.snapshots.host.activeId,null);assert.equal(f.snapshots.guest.ownActive,false);
  assert.deepEqual(f.errors,[]);
  await f.h.dispose();await f.g.dispose();
});
test('host invite does not activate media before explicit guest acceptance',async()=>{
  const f=setup();await flush();await f.h.invite(guest);await flush();
  assert.ok(f.snapshots.guest.invite);assert.equal(f.events.length,0);
  await f.g.declineInvite();await flush();
  assert.equal(f.snapshots.host.invite,null);assert.equal(f.events.length,0);
  await f.h.invite(guest);await flush();await f.g.acceptInvite();await flush();
  assert.equal(f.snapshots.host.activeId,guest);assert.equal(f.snapshots.guest.ownActive,true);
  await f.g.end();await flush();assert.equal(f.snapshots.host.activeId,null);
  assert.deepEqual(f.errors,[]);await f.g.dispose();await f.h.dispose();
});
