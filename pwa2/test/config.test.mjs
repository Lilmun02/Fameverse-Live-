import test from 'node:test';
import assert from 'node:assert/strict';
import { publicAuthConfig } from '../src/config.mjs';
const env = (url, key) => ({ VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: key });
test('valid public configuration', () => {
  assert.deepEqual(publicAuthConfig(env('https://example.supabase.co/', 'sb_publishable_test')), { url: 'https://example.supabase.co', key: 'sb_publishable_test' });
});
test('missing configuration fails closed', () => assert.equal(publicAuthConfig({}), null));
test('private credentials rejected', () => assert.equal(publicAuthConfig(env('https://example.supabase.co', 'sb_secret_test')), null));
test('invalid or insecure endpoints rejected', () => {
  for (const url of ['http://example.supabase.co','https://example.com','https://example.supabase.co/path','https://user@example.supabase.co','https://example.supabase.co/?x=y']) {
    assert.equal(publicAuthConfig(env(url, 'sb_publishable_test')), null);
  }
});
