import test from 'node:test';
import assert from 'node:assert/strict';
import {createCommunityData} from '../src/community-data.mjs';

const userId='signed-fixture';
const file=new Blob(['fixture'],{type:'image/png'});
function fixture({decision='accepted',receiptOwner=userId,swapAfterUpload=false}={}){
  const writes=[];
  let actor=userId;
  const client={
    auth:{getSession:async()=>({data:{session:{user:{id:actor},access_token:'fixture'}}})},
    rpc(name,args){
      assert.equal(name,'get_my_fameverse_policy_status');
      assert.deepEqual(args,{p_policy_version:'2026-10'});
      return {abortSignal:async()=>({data:[{user_id:userId,policy_version:'2026-10',decision}]})};
    },
    storage:{from(bucket){
      assert.equal(bucket,'profile-avatars');
      return {
        async upload(path,body,opts){
          assert.match(path,/^signed-fixture\/avatar-.*\.png$/);
          assert.equal(body,file);
          assert.equal(opts.upsert,false);
          writes.push('upload');
          if(swapAfterUpload)actor='other-fixture';
          return {};
        },
        getPublicUrl:path=>({data:{publicUrl:'https://media.example.invalid/'+path}})
      };
    }},
    from(table){
      assert.equal(table,'profiles');
      return {update(fields){
        return {eq(key,owner){
          assert.equal(key,'id');
          assert.equal(owner,userId);
          return {select:()=>({single:()=>({abortSignal:async()=>{
            writes.push('profile');
            return {data:{id:receiptOwner,avatar_url:fields.avatar_url}};
          }})})};
        }};
      }};
    }
  };
  return {writes,save:()=>createCommunityData(client,userId).saveAvatar(file,new AbortController().signal)};
}

test('Edit PFP returns the verified own-profile receipt after policy and upload',async()=>{
  const f=fixture();
  assert.match((await f.save()).avatar,/signed-fixture\/avatar-.*\.png$/);
  assert.deepEqual(f.writes,['upload','profile']);
});
test('unsigned policy prevents any photo upload or profile write',async()=>{
  const f=fixture({decision:'unsigned'});
  await assert.rejects(f.save(),/acceptance required/);
  assert.deepEqual(f.writes,[]);
});
test('account switch during upload prevents the profile write',async()=>{
  const f=fixture({swapAfterUpload:true});
  await assert.rejects(f.save(),/Session changed/);
  assert.deepEqual(f.writes,['upload']);
});
test('a different-account receipt never becomes the displayed photo',async()=>{
  await assert.rejects(fixture({receiptOwner:'other-fixture'}).save(),/not verified/);
});
