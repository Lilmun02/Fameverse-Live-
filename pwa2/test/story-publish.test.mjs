import test from 'node:test';
import assert from 'node:assert/strict';
import {validateStoryMedia,publishStory} from '../src/story-publish.mjs';
const file={size:123,type:'image/png'},userId='creator';
function fixture(overrides={}){
  const calls=[];
  const client={storage:{from(name){assert.equal(name,'fameverse-stories');return {upload:async(path,body,opts)=>{calls.push(['upload',path,opts]);return {error:null};}};}},rpc:async(name,args)=>{calls.push([name,args]);return {data:[{id:'story'}],error:null};}};
  return {calls,args:{client,userId,file,caption:' hello ',requireAccepted:async()=>calls.push(['policy']),verifyAccount:async()=>'session',makeId:()=> 'unique',...overrides}};
}
test('validates exact native MIME types and size cap',()=>{
  assert.deepEqual(validateStoryMedia(file,' hi '),{type:'photo',extension:'png',caption:'hi'});
  assert.throws(()=>validateStoryMedia({size:123,type:'text/html'},''));
  assert.throws(()=>validateStoryMedia({size:51*1024*1024,type:'video/mp4'},''));
});
test('posts actual media before story RPC, with own account path',async()=>{
  const {calls,args}=fixture();assert.equal(await publishStory(args),'story');
  assert.deepEqual(calls,[['policy'],['upload','creator/unique.png',{contentType:'image/png',upsert:false}],['create_creator_story',{p_media_type:'photo',p_media_path:'creator/unique.png',p_caption:'hello'}]]);
});
test('declined policy never uploads',async()=>{
  const {calls,args}=fixture({requireAccepted:async()=>{throw Error('restricted');}});await assert.rejects(publishStory(args));assert.equal(calls.length,0);
});
test('changed session after upload prevents publish',async()=>{
  let n=0;const {calls,args}=fixture({verifyAccount:async()=>String(++n)});await assert.rejects(publishStory(args),/Session changed/);assert.equal(calls.length,2);
});
