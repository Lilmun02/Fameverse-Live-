import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalCameraPreview} from '../src/local-camera-preview.mjs';
import {readFileSync} from 'node:fs';
test('camera preview is opt-in, video only, and stops on dispose',async()=>{
  let stops=0,requests=0,shown=0;
  const stream={getTracks:()=>[{stop:()=>stops++}]};
  const preview=createLocalCameraPreview({getMedia:async constraints=>{requests++;assert.equal(constraints.audio,false);assert.equal(constraints.video.facingMode.ideal,'user');return stream;},onStream:value=>{assert.equal(value,stream);shown++;},onError:()=>assert.fail('camera error')});
  assert.equal(requests,0);await preview.start();await preview.start();assert.equal(requests,1);assert.equal(shown,1);
  preview.dispose();preview.dispose();assert.equal(stops,1);
});
test('camera stream resolved after leaving is stopped, never shown',async()=>{
  let resolve,stops=0;
  const preview=createLocalCameraPreview({getMedia:()=>new Promise(r=>{resolve=r;}),onStream:()=>assert.fail('late camera'),onError:()=>assert.fail('late error')});
  const start=preview.start();preview.dispose();resolve({getTracks:()=>[{stop:()=>stops++}]});await start;assert.equal(stops,1);
});
test('native setup uses real policy gate and draft save',()=>{
  const source=readFileSync(new URL('../src/live-setup.jsx',import.meta.url),'utf8');
  assert.match(source,/data\.policy\(controller\.signal\)/);
  assert.match(source,/policy!=='accepted'/);
  assert.match(source,/data\.saveLiveDraft\(draft,controller\.signal\)/);
  assert.doesNotMatch(source,/getUserMedia|createLocalCameraPreview|Preview camera/);
});

import {createHostRoomData} from '../src/host-room-data.mjs';
import {createCommunityData} from '../src/community-data.mjs';
test('Studio wishlist uses registered media entries and carries selected IDs to a room',async()=>{
  let insert;
  const auth={getSession:async()=>({data:{session:{user:{id:'self'},access_token:'fixture'}}})};
  function query(data){
    const q={abortSignal:async()=>({data}),insert:row=>{insert=row;return query(row)}};
    for(const k of ['select','eq','gte','limit','update','lt','single','maybeSingle'])q[k]=()=>q;
    return q;
  }
  const client={auth,from:name=>query(name==='creator_live_drafts'?{user_id:'self',wishlist_gift_ids:['rose','welcome-to-fameverse','test','retired']}:[]),
    rpc:name=>query(name==='get_fameverse_gift_catalog'?
      [{gift_id:'rose',label:'Rose',cost_coins:1},{gift_id:'welcome-to-fameverse',label:'Welcome to Fameverse',cost_coins:100,category:'fameverse',cinematic:true,video_url:'https://example.com/welcome.mp4'},{gift_id:'test',label:'Test',cost_coins:5,category:'private'}]:
      [{user_id:'self',policy_version:'2026-10',decision:'accepted'}])};
  const {selected}=await createCommunityData(client,'self').wishlistOptions(new AbortController().signal);
  assert.deepEqual(selected,['welcome-to-fameverse']);
  const rooms=createHostRoomData({client,userId:'self',policy:async()=>'accepted'});
  const draft={profile:{id:'self'},title:'Fixture',goal:''};
  for(const wishlist of [['rose','rose'],Array.from({length:11},(_,i)=>String(i)),['']]){
    await assert.rejects(rooms.open({...draft,wishlist}),/Invalid gift wishlist/);
  }
  assert.equal(insert,undefined);
  await rooms.open({...draft,wishlist:selected});
  assert.deepEqual(insert.wishlist_gift_ids,['welcome-to-fameverse']);
});
