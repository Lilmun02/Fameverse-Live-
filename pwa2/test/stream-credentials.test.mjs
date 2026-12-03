import test from 'node:test';
import assert from 'node:assert/strict';
import {issueStreamCredentials} from '../src/stream-credentials.mjs';
const userId='user',roomId='room',role='viewer';
const valid={api_key:'key',user_token:'stream-token',user_id:userId,call_id:'fv_'+roomId,role};
const client={auth:{getSession:async()=>({data:{session:{user:{id:userId},access_token:'session-token'}}})}};
test('browser Stream request is same origin and returns identity-bound credentials',async()=>{
  const result=await issueStreamCredentials({client,userId,roomId,role,fetchImpl:async(url,init)=>{
    assert.equal(url,'/api/stream-token');assert.equal(init.headers.authorization,'Bearer session-token');
    assert.equal(init.cache,'no-store');assert.deepEqual(JSON.parse(init.body),{room_id:roomId,role});
    return Response.json(valid);
  }});
  assert.deepEqual(result,{apiKey:'key',token:'stream-token',userId,callId:'fv_room'});
});
test('browser rejects another account, another room, and upstream failure',async()=>{
  for(const response of [Response.json({...valid,user_id:'other'}),Response.json({...valid,call_id:'fv_other'}),Response.json({error:'denied'},{status:403})]){
    await assert.rejects(issueStreamCredentials({client,userId,roomId,role,fetchImpl:async()=>response}));
  }
});
test('account switch while credential request is pending invalidates token',async()=>{
  let calls=0;
  const switching={auth:{getSession:async()=>({data:{session:{user:{id:++calls===1?userId:'other'},access_token:'token'}}})}};
  await assert.rejects(issueStreamCredentials({client:switching,userId,roomId,role,fetchImpl:async()=>Response.json(valid)}),/Session changed/);
});
