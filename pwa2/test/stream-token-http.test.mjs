import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';

const room='12345678-1234-4234-8234-123456789abc';
const user='87654321-4321-4321-8321-abcdefabcdef';

test('exported Web handler preserves HTTP denial and authenticated token delegation on loopback',async(t)=>{
  const realFetch=globalThis.fetch;
  const previousUrl=process.env.VITE_SUPABASE_URL;
  const previousKey=process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  process.env.VITE_SUPABASE_URL='https://example.supabase.co';
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY='sb_publishable_fixture';
  let upstreamCalls=0;
  globalThis.fetch=async(url,init)=>{
    upstreamCalls++;
    assert.equal(url,'https://example.supabase.co/functions/v1/stream-token');
    assert.equal(init.headers.authorization,'Bearer aaa.bbb.ccc');
    assert.deepEqual(JSON.parse(init.body),{room_id:room,role:'host'});
    return Response.json({api_key:'public-key',user_token:'fixture-token',user_id:user,call_id:'fv_'+room,role:'host',secret:'not-returned'});
  };
  let endpoint;
  try{endpoint=(await import('../api/stream-token.js?http-fixture')).default;}
  finally{globalThis.fetch=realFetch;}
  t.after(()=>{
    if(previousUrl===undefined)delete process.env.VITE_SUPABASE_URL;else process.env.VITE_SUPABASE_URL=previousUrl;
    if(previousKey===undefined)delete process.env.VITE_SUPABASE_PUBLISHABLE_KEY;else process.env.VITE_SUPABASE_PUBLISHABLE_KEY=previousKey;
  });
  const server=createServer(async(req,res)=>{
    try{
      const chunks=[];
      for await(const chunk of req)chunks.push(chunk);
      const body=Buffer.concat(chunks);
      const response=await endpoint.fetch(new Request('http://'+req.headers.host+req.url,{
        method:req.method,headers:req.headers,...(body.length?{body}:{}),
      }));
      res.writeHead(response.status,Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
    }catch{res.writeHead(500);res.end();}
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const origin='http://127.0.0.1:'+server.address().port;
  const get=await realFetch(origin+'/api/stream-token');
  assert.equal(get.status,405);
  assert.equal(get.headers.get('cache-control'),'no-store');
  const denied=await realFetch(origin+'/api/stream-token',{method:'POST',headers:{origin,'content-type':'application/json'},body:'{}'});
  assert.equal(denied.status,401);
  const valid=await realFetch(origin+'/api/stream-token',{method:'POST',headers:{origin,authorization:'Bearer aaa.bbb.ccc','content-type':'application/json'},body:JSON.stringify({room_id:room,role:'host'})});
  assert.equal(valid.status,200);
  assert.equal(valid.headers.get('cache-control'),'no-store');
  assert.deepEqual(await valid.json(),{api_key:'public-key',user_token:'fixture-token',user_id:user,call_id:'fv_'+room,role:'host'});
  assert.equal(upstreamCalls,1);
});
