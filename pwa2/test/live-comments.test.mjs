import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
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

test('bounded history never permanently freezes the room after 500 unique messages',async()=>{
  let count=0;const receiver=createCommentReceiver({lookup:async id=>({id,name:'Real'}),onComment:()=>count++});
  for(let i=0;i<1002;i++)assert.equal(await receiver.receive({id:String(i),userId:'x',text:'hi'}),true);
  assert.equal(await receiver.receive({id:'1001',userId:'x',text:'hi'}),false);
  assert.equal(count,1002);
});
test('authoritative gifter badge overrides a fabricated payload badge',async()=>{
  const output=[];const receiver=createCommentReceiver({lookup:async id=>({id,name:'Real',gifterLevel:3}),onComment:m=>output.push(m)});
  await receiver.receive({id:'x',userId:'u',text:'hi',gifterLevel:999});
  assert.equal(output[0].gifterLevel,3);
});
test('failed profile lookup releases pending dedupe reservation',async()=>{
  let attempt=0;const receiver=createCommentReceiver({lookup:async id=>{if(++attempt===1)throw Error('temporary');return {id,name:'Real'};},onComment:()=>{}});
  const msg={id:'a',userId:'u',text:'hi'};assert.equal(await receiver.receive(msg),false);assert.equal(await receiver.receive(msg),true);
});

test('live composer retains keyboard send and offers a guarded explicit submit action',()=>{
  const source=readFileSync(new URL('../src/live-comments.jsx',import.meta.url),'utf8');
  const form=source.match(/<form onSubmit=\{send\}>[\s\S]*?<\/form>/)?.[0];
  assert.ok(form);
  assert.match(form,/enterKeyHint="send"/);
  assert.match(form,/<button type="submit" aria-label="Send comment"/);
  assert.match(form,/disabled=\{submitting\|\|!ready\|\|!text\.trim\(\)\}/);
});

test('new comments do not force someone reading older history to the bottom',()=>{
  const source=readFileSync(new URL('../src/live-comments.jsx',import.meta.url),'utf8');
  assert.match(source,/const atBottom=useRef\(true\)/);
  assert.match(source,/if\(list\.current&&atBottom\.current\)list\.current\.scrollTop=list\.current\.scrollHeight/);
  assert.match(source,/onScroll=\{trackScroll\}/);
});

test('pending sends are scoped to their originating live session',()=>{
  const source=readFileSync(new URL('../src/live-comments.jsx',import.meta.url),'utf8');
  assert.match(source,/sending\.current=current/);
  assert.match(source,/if\(sending\.current===current\)\{sending\.current=null;if\(!current\.signal\.aborted\)setSubmitting\(false\)/);
  assert.match(source,/sending\.current=null;setSubmitting\(false\);setMessages\(\[\]\)/);
});

test('mini profile is a compact card containing no unapproved profile detail or fabricated level',()=>{
  const source=readFileSync(new URL('../src/live-comments.jsx',import.meta.url),'utf8');
  const card=source.slice(source.indexOf('role="dialog" aria-label="Mini profile"'),source.indexOf('list.current.closest(\'.fv-live-canvas\'))}'));
  const css=readFileSync(new URL('../src/live-comments.css',import.meta.url),'utf8');
  assert.match(card,/mini\.profile\.avatar/);
  assert.match(card,/Number\.isSafeInteger\(mini\.profile\.gifterLevel\)/);
  assert.doesNotMatch(card,/mini\.profile\.(bio|username)|Gifts Sent|Followers/);
  assert.match(card,/mini\.profile\.friends\?<span>Friends<\/span>/);
  assert.match(css,/\.fv-live-mini-profile \{[^}]*display:flex;[^}]*max-height:88px/);
});
