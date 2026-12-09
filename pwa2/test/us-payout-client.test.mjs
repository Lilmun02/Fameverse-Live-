import test from 'node:test';import assert from 'node:assert/strict';
import {makeUSPayoutProxy} from '../api/us-payout.js';
import {payoutAction} from '../src/us-payout-client.mjs';
const env={VITE_SUPABASE_URL:'https://fixture.supabase.co',VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_fixture'};
test('same-origin payout proxy forwards user authentication, not service credentials',async()=>{
 const handler=makeUSPayoutProxy({env,fetchImpl:async(url,opts)=>{assert.equal(url,'https://fixture.supabase.co/functions/v1/stripe-us-payout');assert.equal(opts.headers.authorization,'Bearer a.b.c');return Response.json({enabled:true});}});
 const req=origin=>new Request('https://preview.example/api/us-payout',{method:'POST',headers:{origin,authorization:'Bearer a.b.c','content-type':'application/json'},body:'{"action":"status"}'});
 assert.equal((await handler(req('https://bad.example'))).status,403);
 assert.equal((await handler(req('https://preview.example'))).status,200);
});
test('client rejects a switched account after response',async()=>{
 let calls=0;const client={auth:{getSession:async()=>({data:{session:{user:{id:++calls===1?'a':'b'},access_token:'token'}}})}};
 await assert.rejects(payoutAction(client,'a',{action:'status'},undefined,async()=>Response.json({enabled:true})),/Session changed/);
});
