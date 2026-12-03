import test from 'node:test';
import assert from 'node:assert/strict';
import {createCommunityData} from '../src/community-data.mjs';
const session={user:{id:'me'},access_token:'token'};
function fixture({changed=false,fail=false}={}) {
  const calls=[]; let checks=0;
  const client={auth:{getSession:async()=>({data:{session:changed&&++checks>2?{...session,access_token:'new'}:session}})},
    from(table){
      assert.equal(table,'profiles');
      const call={};calls.push(call);
      const builder={
        select(fields){assert.equal(fields,'id,username,display_name,bio,avatar_url,created_at');return this;},
        neq(column,value){assert.equal(column,'id');assert.equal(value,'me');return this;},
        ilike(column,pattern){call.column=column;call.pattern=pattern;return this;},
        order(column){assert.equal(column,'id');return this;},
        limit(n){assert.equal(n,50);return this;},
        async abortSignal(signal){assert.ok(signal instanceof AbortSignal);
          if(fail)return {error:Error('backend error')};
          return {data:[{id:'outside',username:'creator_one',display_name:'Creator One'},
            {id:'me',username:'creator_one'},{id:'unmatched',username:'someone'}]};
        }
      };return builder;
    }};
  return {data:createCommunityData(client,'me'),calls};
}
const signal=()=>new AbortController().signal;
test('directory search queries both backend columns, excludes self, and deduplicates',async()=>{
  const f=fixture();
  assert.deepEqual((await f.data.searchCreators('@CREATOR_ONE',signal())).map(p=>p.id),['outside']);
  assert.deepEqual(f.calls.map(c=>c.column).sort(),['display_name','username']);
  assert.ok(f.calls.every(c=>c.pattern==='%CREATOR\\_ONE%'));
});
test('blank and wildcard-only requests do not enumerate profiles',async()=>{
  const f=fixture();
  assert.deepEqual(await f.data.searchCreators(' ',signal()),[]);
  assert.deepEqual(await f.data.searchCreators('*',signal()),[]);
  assert.equal(f.calls.length,0);
});
test('percent and backslash are escaped as literal input',async()=>{
  const f=fixture();
  assert.deepEqual(await f.data.searchCreators('a%\\b',signal()),[]);
  assert.equal(f.calls[0].pattern,'%a\\%\\\\b%');
});
test('cancelled search does not query profiles',async()=>{
  const f=fixture(),controller=new AbortController();controller.abort();
  await assert.rejects(f.data.searchCreators('Creator',controller.signal),/Cancelled/);
  assert.equal(f.calls.length,0);
});
test('backend failures and switched accounts fail closed',async()=>{
  await assert.rejects(fixture({fail:true}).data.searchCreators('Creator',signal()),/backend error/);
  await assert.rejects(fixture({changed:true}).data.searchCreators('Creator',signal()),/Session changed/);
});
