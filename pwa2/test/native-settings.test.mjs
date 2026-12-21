import test from 'node:test';
import assert from 'node:assert/strict';
import { createCommunityData, normalizeLiveDraft } from '../src/community-data.mjs';
const signal=()=>new AbortController().signal;
function fixture({accepted=true,existing=true,mismatch=false}={}) {
  let row=existing?{user_id:'a',title:'Old',goal:'Goal',wishlist_gift_ids:['gift']}:null;
  let writes=0;
  const session={user:{id:'a'},access_token:'token'};
  const response=(data)=>({abortSignal:async()=>({data})});
  const client={
    auth:{getSession:async()=>({data:{session}})},
    rpc:()=>response([{user_id:'a',policy_version:'2026-10',decision:accepted?'accepted':'unsigned'}]),
    from:table=>{
      assert.equal(table,'creator_live_drafts');
      return {
        select:()=>({eq:(field,id)=>{assert.equal(field,'user_id');assert.equal(id,'a');return {maybeSingle:()=>response(row)};}}),
        update:payload=>({eq:(field,id)=>{assert.equal(field,'user_id');assert.equal(id,'a');return {select:()=>({maybeSingle:()=>{
          writes++;assert.equal('wishlist_gift_ids' in payload,false);
          if(row)row={...row,...payload};
          return response(mismatch?{user_id:'b',...payload}:row);
        }})};}}),
        upsert:(payload,options)=>({select:()=>({maybeSingle:()=>{
          writes++;assert.equal(payload.user_id,'a');assert.equal(options.ignoreDuplicates,true);assert.equal(options.defaultToNull,false);
          row={...payload};return response(row);
        }})})
      };
    }
  };
  return {data:createCommunityData(client,'a'),row:()=>row,writes:()=>writes};
}
test('live draft validates and trims native field limits',()=>{
  assert.deepEqual(normalizeLiveDraft({title:' Live ',goal:' Goal '}),{title:'Live',goal:'Goal'});
  assert.throws(()=>normalizeLiveDraft({title:'x'.repeat(81),goal:''}));
  assert.throws(()=>normalizeLiveDraft({title:'',goal:'x'.repeat(61)}));
});
test('existing live draft is saved without changing wishlist',async()=>{
  const f=fixture();
  assert.deepEqual(await f.data.liveDraft(signal()),{title:'Old',goal:'Goal'});
  assert.deepEqual(await f.data.saveLiveDraft({title:'New',goal:'New goal'},signal()),{title:'New',goal:'New goal'});
  assert.deepEqual(f.row().wishlist_gift_ids,['gift']);
});
test('missing draft is created only for current account',async()=>{
  const f=fixture({existing:false});
  assert.deepEqual(await f.data.liveDraft(signal()),{title:'',goal:''});
  await f.data.saveLiveDraft({title:'New',goal:''},signal());
  assert.equal(f.row().user_id,'a');
});
test('unsigned accounts cannot save Go Live drafts',async()=>{
  const f=fixture({accepted:false});
  await assert.rejects(f.data.saveLiveDraft({title:'New',goal:''},signal()),/acceptance/);
  assert.equal(f.writes(),0);
});
test('wrong-account save receipt is not accepted',async()=>{
  const f=fixture({mismatch:true});
  await assert.rejects(f.data.saveLiveDraft({title:'New',goal:''},signal()),/not verified/);
});

test('owner correction excludes redundant Live Preferences button and route',async()=>{
  const {readFileSync}=await import('node:fs');
  const read=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8');
  const settings=read('native-settings.jsx');
  assert.doesNotMatch(settings,/Live preferences|LivePreferences|LiveDraftEditor|saveLiveDraft|key:'live'|page==='live'/);
  for(const label of ['Account & security','Notifications','Safety & legal'])assert.ok(settings.includes(label));
  assert.match(read('community.jsx'),/tab === 'live' \? <LiveSetup/);
  assert.match(read('live-setup.jsx'),/data\.saveLiveDraft/);
  const host=read('host-live.jsx');
  assert.match(host,/<LiveActionButtons/);
  assert.match(read('live-action-buttons.jsx'),/className="fv-host-menu"/);
  assert.match(host,/call\.camera\.toggle\(\)/);
  assert.match(host,/call\.microphone\.toggle\(\)/);
  assert.match(host,/call\.camera\.flip\(\)/);
});
