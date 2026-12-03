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
