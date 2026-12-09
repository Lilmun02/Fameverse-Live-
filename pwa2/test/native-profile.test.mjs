import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeProfileEdit, createCommunityData } from '../src/community-data.mjs';
const session={user:{id:'a'},access_token:'token'};
test('profile field validation and native limits',()=>{
  assert.deepEqual(normalizeProfileEdit({display_name:' Creator ',username:' Example ',bio:' bio '}),{display_name:'Creator',username:'example',bio:'bio'});
  for(const fields of [{display_name:''},{display_name:'A',username:'a!'},{display_name:'A',bio:'x'.repeat(161)}])assert.throws(()=>normalizeProfileEdit(fields));
});
test('unsigned accounts cannot write profile changes',async()=>{
  let wrote=false;
  const client={auth:{getSession:async()=>({data:{session}})},rpc:()=>({abortSignal:async()=>({data:[{user_id:'a',policy_version:'2026-10',decision:'unsigned'}]})}),from:()=>{wrote=true;throw Error('Unexpected write');}};
  await assert.rejects(createCommunityData(client,'a').saveProfile({display_name:'Creator'},new AbortController().signal),/acceptance/);
  assert.equal(wrote,false);
});
test('self follow is rejected before network request',async()=>{
  await assert.rejects(createCommunityData({},'a').toggleFollow('a',true,new AbortController().signal),/Invalid follow target/);
});
test('connection stats use distinct real follower and following IDs',async()=>{
  const client={auth:{getSession:async()=>({data:{session}})},from:()=>({select:column=>({eq:()=>({order:()=>({range:()=>({abortSignal:async()=>({data:(column==='follower_id'?['b','c']:['b','d','e']).map(id=>({[column]:id}))})})})})})})};
  assert.deepEqual(await createCommunityData(client,'a').connections('b',new AbortController().signal),{followers:2,following:3,friends:1});
});

test('approved public and own profile show Following then Followers without Friends or public user ID',async()=>{
  const {readFileSync}=await import('node:fs');
  const source=readFileSync(new URL('../src/native-profile.jsx',import.meta.url),'utf8');
  assert.match(source,/\[\['following','Following'\],\['followers','Followers'\]\]/);
  assert.doesNotMatch(source,/\['friends','Friends'\]|User ID/);
  const css=readFileSync(new URL('../src/community.css',import.meta.url),'utf8');
  assert.match(css,/\.native-stats \{[^}]*repeat\(2,minmax\(0,1fr\)\)/);
});

test('private list fails closed for other profiles and invalid directions before any data access',async()=>{
  const service=createCommunityData({},'a');
  const signal=new AbortController().signal;
  await assert.rejects(service.ownConnections('b','followers',0,signal),/Private connection list/);
  await assert.rejects(service.ownConnections('a','friends',0,signal),/Private connection list/);
  await assert.rejects(service.ownConnections('a','followers',-1,signal),/Private connection list/);
});
test('private list queries only own edges and the resulting profile IDs',async()=>{
  const calls=[];
  const client={auth:{getSession:async()=>({data:{session}})},from(table){
    const chain={select(){return this;},eq(column,id){calls.push([column,id]);return this;},order(){return this;},range(from,to){calls.push([from,to]);return this;},in(column,ids){calls.push([column,ids]);return this;},abortSignal:async()=>({data:table==='follows'?[{follower_id:'b'}]:[{id:'b',display_name:'Real connection'},{id:'unrelated',display_name:'Not a connection'}]})};return chain;
  }};
  const result=await createCommunityData(client,'a').ownConnections('a','followers',0,new AbortController().signal);
  assert.deepEqual(result.profiles.map(p=>p.id),['b']);
  assert.deepEqual(calls,[['following_id','a'],[0,49],['id',['b']]]);
  assert.equal(result.next,null);
});
