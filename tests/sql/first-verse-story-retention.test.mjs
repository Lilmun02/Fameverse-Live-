import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import test from 'node:test';

const { PGlite } = await import(process.env.PGLITE_MODULE
  ? pathToFileURL(process.env.PGLITE_MODULE) : '@electric-sql/pglite');
const sql = await readFile(new URL('../../supabase/release-candidates/first_verse_story_retention.sql', import.meta.url), 'utf8');
const author = '00000000-0000-4000-8000-000000000001';
const stranger = '00000000-0000-4000-8000-000000000002';
const story = '00000000-0000-4000-8000-000000000010';
const object = '00000000-0000-4000-8000-000000000020';
const digest = 'a'.repeat(64);

test('Story retention requires a verified unchanged object through twelve hours', async t => {
  const db = await PGlite.create();
  t.after(() => db.close());
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema fv_first_verse_private;
    grant usage on schema fv_first_verse_private to service_role;
    create schema storage;
    create table storage.objects (
      id uuid primary key, bucket_id text, name text, owner_id text, version text,
      created_at timestamptz, updated_at timestamptz, metadata jsonb
    );
    create table public.creator_stories (
      id uuid primary key, creator_user_id uuid, media_path text, created_at timestamptz,
      expires_at timestamptz, deleted_at timestamptz
    );
  `);
  if (!process.env.STORY_BASELINE) await db.exec(sql);
  const path = `${author}/clip.mp4`;
  await db.query(`insert into public.creator_stories values
    ($1,$2,$3,now()-interval '13 hours',now()+interval '11 hours',null)`, [story, author, path]);
  const verify = async ({ objectId = object, revision = 'version-one', size = 42, sha = digest } = {}) =>
    (await db.query('select fv_first_verse_private.record_story_retention($1,$2,$3,$4,$5) as admitted',
      [story,objectId,revision,size,sha])).rows[0].admitted;
  assert.equal(await verify(), false, 'a Story row alone is not proof');
  await db.query(`insert into storage.objects values ($1,'fameverse-stories',$2,$3,'version-one',
    now()-interval '14 hours',now()-interval '14 hours','{"size":42}')`, [object,path,author]);
  await db.exec("update public.creator_stories set deleted_at=created_at+interval '11 hours 59 min'");
  assert.equal(await verify(), false);
  await db.exec("update public.creator_stories set deleted_at=null,expires_at=created_at+interval '11 hours 59 min'");
  assert.equal(await verify(), false);
  await db.exec("update public.creator_stories set expires_at=created_at+interval '24 hours',created_at=now()-interval '11 hours 59 min'");
  assert.equal(await verify(), false);
  await db.exec("update public.creator_stories set created_at=now()-interval '13 hours'");
  await db.query('update storage.objects set owner_id=$1', [stranger]);
  assert.equal(await verify(), false);
  await db.query('update storage.objects set owner_id=$1,updated_at=now()', [author]);
  assert.equal(await verify(), false, 'file replaced after Story publication');
  await db.exec("update storage.objects set updated_at=created_at");
  assert.equal(await verify({ revision:'version-two' }), false);
  assert.equal(await verify({ size:41 }), false);
  assert.equal(await verify({ sha:'bad' }), false);
  await db.exec('set role authenticated');
  await assert.rejects(verify(), { code:'42501' });
  await db.exec('reset role; set role service_role');
  assert.equal(await verify(), true);
  assert.equal(await verify(), false, 'retry cannot create another receipt');
  await assert.rejects(db.exec('select * from fv_first_verse_private.story_retention_receipts'), { code:'42501' });
  await db.exec('reset role; delete from storage.objects');
  assert.equal(await verify(), false);
  assert.deepEqual((await db.query('select actor,media_sha256 from fv_first_verse_private.story_retention_receipts')).rows,
    [{ actor:author,media_sha256:digest }], 'later cleanup does not erase valid past observation');
});
