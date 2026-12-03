import test from 'node:test';
import assert from 'node:assert/strict';
import endpoint,{makeStreamTokenHandler} from '../api/stream-token.js';
const room='12345678-1234-4234-8234-123456789abc';
const user='87654321-4321-4321-8321-abcdefabcdef';
const env={VITE_SUPABASE_URL:'https://example.supabase.co',VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test'};
function request({method='POST',authorization='Bearer aaa.bbb.ccc',origin='https://pwa.example',body={room_id:room,role:'viewer'}}={}){
  return new Request('https://pwa.example/api/stream-token',{method,headers:{authorization,origin,'content-type':'application/json'},...(method==='POST'?{body:JSON.stringify(body)}:{})});
}
test('Vercel entry uses the Web fetch handler and returns a real method denial',async()=>{
  assert.equal(typeof endpoint,'object');
  assert.equal(typeof endpoint.fetch,'function');
  const result=await endpoint.fetch(request({method:'GET'}));
  assert.ok(result instanceof Response);
  assert.equal(result.status,405);
  assert.equal(result.headers.get('cache-control'),'no-store');
  assert.deepEqual(await result.json(),{error:'method-not-allowed'});
});
test('same-origin bridge delegates exactly the caller credential and validated room',async()=>{
  let calls=0;
  const handler=makeStreamTokenHandler({env,fetchImpl:async(url,init)=>{
    calls++;
    assert.equal(url,'https://example.supabase.co/functions/v1/stream-token');
    assert.equal(init.headers.authorization,'Bearer aaa.bbb.ccc');
    assert.equal(init.headers.apikey,env.VITE_SUPABASE_PUBLISHABLE_KEY);
    assert.deepEqual(JSON.parse(init.body),{room_id:room,role:'viewer'});
    assert.equal(init.redirect,'error');
    return Response.json({api_key:'public-stream-key',user_token:'user-token',user_id:user,call_id:'fv_'+room,role:'viewer'});
  }});
  const result=await handler(request());
  assert.equal(result.status,200);assert.equal(calls,1);
  assert.equal(result.headers.get('cache-control'),'no-store');
  assert.equal((await result.json()).user_id,user);
});
test('bridge rejects invalid method, origin, auth, room or role before upstream',async()=>{
  const handler=makeStreamTokenHandler({env,fetchImpl:async()=>assert.fail('unexpected upstream request')});
  for(const [opts,status] of [[{method:'GET'},405],[{origin:'https://other.example'},403],[{authorization:''},401],[{body:{room_id:'invalid',role:'viewer'}},400],[{body:{room_id:room,role:'admin'}},400]]){
    assert.equal((await handler(request(opts))).status,status);
  }
});
test('upstream policy rejection is not bypassed or leaked',async()=>{
  const handler=makeStreamTokenHandler({env,fetchImpl:async()=>Response.json({error:'policy-restricted-host',sensitive:'not-for-client'},{status:403})});
  const result=await handler(request({body:{room_id:room,role:'host'}}));
  assert.equal(result.status,403);
  assert.deepEqual(await result.json(),{error:'stream-token-rejected'});
});
test('wrong room or malformed upstream token is rejected',async()=>{
  const handler=makeStreamTokenHandler({env,fetchImpl:async()=>Response.json({api_key:'key',user_token:'token',user_id:user,call_id:'wrong-room',role:'viewer'})});
  assert.equal((await handler(request())).status,502);
});
