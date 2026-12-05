import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const local = JSON.parse(readFileSync(process.env.FV_LOCAL_STATUS_FILE, 'utf8'));
const api = new URL(local.API_URL);
const db = new URL(local.DB_URL);
for (const url of [api, db]) {
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname),
    'Rehearsal must target loopback only');
}
const anon = local.ANON_KEY;
const admin = local.SERVICE_ROLE_KEY;
assert.ok(anon && admin, 'Missing local credentials');
function sql(command) {
  execFileSync('psql', [db.href, '-X', '-v', 'ON_ERROR_STOP=1', '-c', command], {stdio: 'inherit'});
}
function file(path) {
  execFileSync('psql', [db.href, '-X', '-v', 'ON_ERROR_STOP=1', '-f', path], {stdio: 'inherit'});
}
sql('create table public.profiles (id uuid primary key references auth.users(id), display_name text, username text, avatar_url text)');
file('supabase/migrations/20260927_creator_stories_v1.sql');
file('supabase/drafts/ota005_profile_highlights.sql');
sql("notify pgrst, 'reload schema'");

async function request(path, {token = anon, key = anon, method = 'GET', body, headers = {}} = {}) {
  const response = await fetch(new URL(path, api), {
    method, headers: {apikey: key, Authorization: 'Bearer ' + token,
      ...(body !== undefined && !Buffer.isBuffer(body) ? {'Content-Type': 'application/json'} : {}), ...headers},
    body: body === undefined ? undefined : Buffer.isBuffer(body) ? body : JSON.stringify(body)
  });
  const content = await response.text();
  let data;
  try { data = JSON.parse(content); } catch { data = content; }
  return {status: response.status, ok: response.ok, data};
}
function pass(result, label) {
  assert.ok(result.ok, label + ': HTTP ' + result.status + ' ' + JSON.stringify(result.data));
  console.log('PASS: ' + label);
  return result.data;
}
function denied(result, label) {
  assert.ok(result.status >= 400 && result.status < 500, label + ': expected authorization/constraint rejection, got ' + result.status);
  console.log('PASS: ' + label);
}
async function account(email) {
  const password = 'LocalRehearsal-only-2026!';
  const user = pass(await request('/auth/v1/admin/users', {method: 'POST', token: admin, key: admin, body: {email, password, email_confirm: true}}), 'create local fixture account');
  const session = pass(await request('/auth/v1/token?grant_type=password', {method: 'POST', body: {email, password}}), 'authenticate fixture account');
  assert.equal(session.user.id, user.id);
  return {id: user.id, token: session.access_token};
}
const owner = await account('ota005-owner@example.com');
const visitor = await account('ota005-visitor@example.com');
const table = '/rest/v1/creator_profile_highlights';
let reachable = false;
for (let i = 0; i < 20; i++) {
  const result = await request(table + '?select=id', {token: owner.token});
  if (result.ok) { reachable = true; break; }
  await sleep(500);
}
assert.ok(reachable, 'PostgREST did not expose local rehearsal table');
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aEioAAAAASUVORK5CYII=', 'base64');
const other = Buffer.concat([png, Buffer.from('different-bytes')]);
async function upload(bucket, path, bytes, account) {
  return request('/storage/v1/object/' + bucket + '/' + path, {method: 'POST', token: account.token, body: bytes, headers: {'Content-Type': 'image/png', 'x-upsert': 'false'}});
}
async function story(name) {
  const path = owner.id + '/' + name + '.png';
  pass(await upload('fameverse-stories', path, png, owner), 'upload actual source Story ' + name);
  const rows = pass(await request('/rest/v1/rpc/create_creator_story', {method: 'POST', token: owner.token, body: {p_media_type: 'photo', p_media_path: path, p_caption: name}}), 'create Story ' + name);
  return {id: rows[0].story_id, path, caption: name};
}
async function copy(source, path, account = owner) {
  return request('/storage/v1/object/copy', {method: 'POST', token: account.token, body: {bucketId: 'fameverse-stories', sourceKey: source.path, destinationBucket: 'fameverse-highlights', destinationKey: path}});
}
function row(source, path, who = owner.id) {
  return {owner_user_id: who, source_story_id: source.id, media_type: 'photo', media_path: path, caption: source.caption};
}
async function insert(value, who = owner) {
  return request(table, {method: 'POST', token: who.token, headers: {Prefer: 'return=representation'}, body: value});
}
async function sign(path, who) {
  return request('/storage/v1/object/sign/fameverse-highlights/' + path, {method: 'POST', token: who.token, body: {expiresIn: 60}});
}
const first = await story('active');
const path = owner.id + '/highlights/active.png';
denied(await copy(first, visitor.id + '/highlights/stolen.png', visitor), 'visitor cannot copy owner source');
pass(await copy(first, path), 'copy original media across real Storage buckets');
denied(await sign(path, visitor), 'unpublished private copy not accessible to visitor');
denied(await insert(row(first, path), visitor), 'visitor cannot publish under another account');
const mismatch = owner.id + '/highlights/mismatch.png';
pass(await upload('fameverse-highlights', mismatch, other, owner), 'create mismatched media fixture');
denied(await insert(row(first, mismatch)), 'mismatched bytes cannot claim original Story');
const [highlight] = pass(await insert(row(first, path)), 'owner publishes actual copied active Story');
assert.ok(highlight.id);
const visible = pass(await request(table + '?owner_user_id=eq.' + owner.id, {token: visitor.token}), 'visitor reads published Highlights');
assert.equal(visible.length, 1);
const signed = pass(await sign(path, visitor), 'visitor can sign published media');
const signedPath = signed.signedURL ?? signed.signedUrl;
assert.ok(signedPath, 'Missing signed URL');
const media = await fetch(new URL(signedPath.startsWith('/storage/v1/') ? signedPath : '/storage/v1' + signedPath, api));
assert.ok(media.ok);
assert.deepEqual(Buffer.from(await media.arrayBuffer()), png, 'signed copy must equal source bytes');
console.log('PASS: signed copy preserves original bytes');
const dup = owner.id + '/highlights/duplicate.png';
pass(await copy(first, dup), 'copy duplicate fixture');
denied(await insert(row(first, dup)), 'duplicate highlight is rejected');

const expired = await story('expired');
const expPath = owner.id + '/highlights/expired.png';
pass(await copy(expired, expPath), 'copy expiry fixture');
assert.match(expired.id, /^[0-9a-f-]{36}$/);
sql("update public.creator_stories set created_at = now() - interval '2 days', expires_at = now() - interval '1 day' where id = '" + expired.id + "'");
denied(await insert(row(expired, expPath)), 'expired Story cannot be newly highlighted');
const deleted = await story('deleted');
const deletedPath = owner.id + '/highlights/deleted.png';
pass(await copy(deleted, deletedPath), 'copy deleted fixture');
pass(await request('/rest/v1/rpc/delete_creator_story', {method: 'POST', token: owner.token, body: {p_story_id: deleted.id}}), 'delete source Story');
denied(await insert(row(deleted, deletedPath)), 'deleted Story cannot be newly highlighted');

const forbiddenDelete = pass(await request(table + '?id=eq.' + highlight.id, {method: 'DELETE', token: visitor.token, headers: {Prefer: 'return=representation'}}), 'visitor delete request returns no rows');
assert.deepEqual(forbiddenDelete, []);
assert.equal(pass(await request(table + '?id=eq.' + highlight.id, {token: owner.token}), 'highlight survives visitor deletion attempt').length, 1);
const removed = pass(await request(table + '?id=eq.' + highlight.id, {method: 'DELETE', token: owner.token, headers: {Prefer: 'return=representation'}}), 'owner removes Highlight');
assert.equal(removed.length, 1);
denied(await sign(path, visitor), 'removed Highlight cannot be newly signed by visitor');
const active = pass(await request('/rest/v1/rpc/list_active_creator_stories', {method: 'POST', token: owner.token, body: {}}), 'read active Stories after Highlight removal');
assert.ok(active.some(s => s.story_id === first.id), 'original Story was changed by Highlight removal');
console.log('PASS: original Story independent; local rehearsal complete');
