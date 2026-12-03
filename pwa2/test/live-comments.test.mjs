import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeComment,createCommentReceiver,makeComment} from '../src/live-comments.mjs';
test('native comments accept only valid bounded text and stable identity',()=>{
  assert.equal(normalizeComment({id:'a',userId:'x',text:'   '}),null);
  assert.equal(normalizeComment({id:'a',text:'hello'}),null);
  assert.equal(normalizeComment({id:'a',userId:'x',text:'z'.repeat(200)}).text.length,160);
  assert.deepEqual(makeComment({profile:{id:'x',name:'Real'},text:' hi ',id:'a'}),{id:'comment-a',userId:'x',text:'hi',user:'Real'});
});
test('duplicate events and supplied display name are not trusted',async()=>{
  const output=[];
  const receiver=createCommentReceiver({lookup:async id=>({id,name:'Real profile'}),onComment:value=>output.push(value)});
  const event={id:'a',userId:'x',user:'Fake name',text:'hello'};
  assert.equal(await receiver.receive(event),true);
  assert.equal(await receiver.receive(event),false);
  assert.deepEqual(output,[{id:'a',userId:'x',text:'hello',user:'Real profile'}]);
});
test('late comment lookup after exit is ignored',async()=>{
  let resolve;const receiver=createCommentReceiver({lookup:()=>new Promise(r=>{resolve=r;}),onComment:()=>assert.fail('late comment')});
  const pending=receiver.receive({id:'a',userId:'x',text:'hello'});receiver.close();resolve({id:'x',name:'X'});
  assert.equal(await pending,false);
});
