import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const script=fileURLToPath(new URL('../scripts/verify-preview-auth.mjs',import.meta.url));
const run=(env)=>spawnSync(process.execPath,[script],{env,encoding:'utf8'});
const valid={VERCEL_ENV:'preview',VITE_SUPABASE_URL:'https://example.supabase.co',VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test-fixture'};
test('preview build refuses missing or malformed public auth configuration',()=>{
  for(const env of [{VERCEL_ENV:'preview'},{...valid,VITE_SUPABASE_URL:'http://example.supabase.co'},{...valid,VITE_SUPABASE_PUBLISHABLE_KEY:'sb_secret_test-fixture'},{...valid,VITE_SUPABASE_URL:'https://example.supabase.co/path'}]){
    const result=run(env);assert.equal(result.status,1);assert.match(result.stderr,/preview blocked/);assert.doesNotMatch(result.stderr,/sb_secret_test-fixture|sb_publishable_test-fixture/);
  }
});
test('configured preview builds and local tests can proceed',()=>{
  assert.equal(run(valid).status,0);
  assert.equal(run({}).status,0);
});
