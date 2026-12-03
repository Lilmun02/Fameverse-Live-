import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'

const { PGlite } = await import(process.env.PGLITE_MODULE ?? '@electric-sql/pglite')
const migration = (name) => readFile(new URL('../migrations/' + name, import.meta.url), 'utf8')
const signed = '00000000-0000-4000-8000-000000000011'
const unsigned = '00000000-0000-4000-8000-000000000012'
const staff = '00000000-0000-4000-8000-000000000013'
const requiredMissions = [
  'complete_profile', 'browse_home', 'browse_discover', 'open_public_profile',
  'follow_creator', 'join_live', 'send_comment', 'view_story',
]

test('verified account completes First Verse and receives one durable private notice', async () => {
  const db = new PGlite()
  const first = async (query, params) => (await db.query(query, params)).rows[0]
  try {
    await db.exec(`
      CREATE ROLE anon;
      CREATE ROLE authenticated;
      CREATE ROLE service_role BYPASSRLS;
      CREATE SCHEMA auth;
      CREATE TABLE auth.users(id uuid PRIMARY KEY);
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      GRANT USAGE ON SCHEMA auth TO authenticated;
      CREATE TABLE public.profile_recognition_awards (
        user_id uuid NOT NULL REFERENCES auth.users(id),
        award_code text NOT NULL, awarded_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (user_id, award_code)
      );
    `)
    for (const name of [
      '20260906_add_account_roles.sql',
      '20260927_first_verse_beta_missions.sql',
      '20261105220000_policy_acceptances_review_only.sql',
    ]) await db.exec(await migration(name))
    await db.exec(`
      create table public.follows(follower_id uuid not null, following_id uuid not null);
      create table public.creator_story_views(viewer_user_id uuid not null);
    `)

    // Provision the exact installed OTA 003 functions as fixture state. Never
    // bypass the preflight in the migration or replay it against any remote DB.
    const ota = await migration('20261202204739_ota003_first_verse_signed_policy_gate.sql')
    const installed = ota.match(/CREATE OR REPLACE FUNCTION[\s\S]*?\$function\$;/g)
    assert.equal(installed?.length, 2)
    assert.deepEqual(installed.map(sql => createHash('md5')
      .update(sql.split('$function$')[1]).digest('hex')), [
      '460614b0f2be3ac643888e6bb5d917ac',
      'c9d4d15b6c3f1c41203ab9c447da4d37',
    ], 'fixture matches the previously verified installed function bodies')
    for (const ddl of installed) await db.exec(ddl)
    if (!process.argv.includes('--without-activity-evidence')) {
      await db.exec(await migration('20261203033500_build48_first_verse_activity_evidence.sql'))
    }

    await db.exec(await migration('20261203020700_build48_private_system_notices.sql'))
    if (!process.argv.includes('--without-receipts')) {
      await db.exec(await migration('20261203021300_build48_achievement_notices.sql'))
    }

    for (const id of [signed, unsigned, staff]) {
      await db.query('insert into auth.users values ($1)', [id])
      await db.query('insert into public.beta_program_members(user_id) values ($1)', [id])
    }
    for (const id of [signed, staff]) {
      await db.query("insert into public.policy_acceptances(user_id,policy_version,decision) values ($1,'2026-10','accepted')", [id])
    }
    await db.query("insert into public.account_roles(user_id,role) values ($1,'admin')", [staff])

    const authenticate = async (id) => {
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id])
      await db.exec('SET ROLE authenticated')
    }
    const status = () => first('select * from public.get_beta_program_status()')
    const record = (mission) => first('select * from public.record_beta_test_mission($1)', [mission])
    const receipts = () => db.query('select event_key, published_at from public.fv_system_user_notices')

    for (const id of [unsigned, staff]) {
      await authenticate(id)
      assert.equal((await status()).enrolled, false)
      assert.equal((await record(requiredMissions[0])).accepted, false)
      assert.deepEqual((await receipts()).rows, [])
    }
    await authenticate(signed)
    assert.equal((await status()).enrolled, true)
    assert.equal((await status()).badge_unlocked, false)
    assert.equal((await record('follow_creator')).accepted, false, 'follow needs own persisted evidence')
    assert.equal((await record('view_story')).accepted, false, 'story view needs own persisted evidence')
    await db.exec('reset role')
    await db.query('insert into public.follows values ($1,$2)', [unsigned, signed])
    await db.query('insert into public.creator_story_views values ($1)', [unsigned])
    await authenticate(signed)
    assert.equal((await record('follow_creator')).accepted, false)
    assert.equal((await record('view_story')).accepted, false)
    await db.exec('reset role')
    await db.query('insert into public.follows values ($1,$2)', [signed, unsigned])
    await db.query('insert into public.creator_story_views values ($1)', [signed])
    await authenticate(signed)
    for (const [i, mission] of requiredMissions.entries()) {
      const result = await record(mission)
      assert.equal(result.accepted, true)
      assert.equal(result.completed_required, i + 1)
      assert.equal(result.badge_unlocked, i === requiredMissions.length - 1)
      if (i < requiredMissions.length - 1) assert.deepEqual((await receipts()).rows, [])
    }
    const earnedAt = (await status()).badge_unlocked_at.toISOString()
    await db.exec('reset role')
    await db.query('delete from public.creator_story_views where viewer_user_id=$1', [signed])
    await authenticate(signed)
    const repeated = await record(requiredMissions.at(-1))
    assert.equal(repeated.accepted, true, 'already credited progress is preserved')
    assert.equal(repeated.completed_required, requiredMissions.length)
    assert.equal((await status()).badge_unlocked_at.toISOString(), earnedAt)
    const notices = (await receipts()).rows
    assert.equal(notices.length, 1, 'one durable receipt follows the real mission RPC')
    assert.equal(notices[0].event_key, 'first-verse-earned')
    assert.equal(notices[0].published_at.toISOString(), earnedAt)
    await authenticate(unsigned)
    assert.deepEqual((await receipts()).rows, [], 'another account cannot read the earned receipt')
  } finally {
    await db.close()
  }
})
