import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {checkHosting} from '../scripts/check-gift-hosting.mjs';

test('gift hosting review rejects missing, HTML and substituted videos',async()=>{
  const request=async(url,options)=>{
    assert.equal(options.redirect,'error');
    assert.equal(new URL(url).origin,'https://fameverse.app');
    return new Response(readFileSync(new URL('../public'+new URL(url).pathname,import.meta.url)),{headers:{'content-type':'video/webm'}});
  };
  assert.deepEqual(await checkHosting(request),[]);
  const results=await checkHosting((url,opts)=>{
    if(url.includes('amethyst_rose'))return new Response(null,{status:404});
    if(url.includes('crystal_heart'))return new Response('HTML');
    if(url.includes('royal_crown'))return new Response('wrong',{headers:{'content-type':'video/webm'}});
    return request(url,opts);
  });
  assert.deepEqual(results,['amethyst_rose HTTP 404','crystal_heart wrong media type','royal_crown checksum mismatch']);
});
