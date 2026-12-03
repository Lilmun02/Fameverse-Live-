import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'

const { PGlite } = await import(process.env.PGLITE_MODULE ?? '@electric-sql/pglite')
const migration = (name) => readFile(new URL('../migrations/' + name, import.meta.url), 'utf8')
const signed = '00000000-0000-4000-8000-000000000011'
const unsigned = '00000000-0000-4000-8000-000000000012'
const staff = '00000000-0000-4000-8000-000000000013'
const eligible = '00000000-0000-4000-8000-000000000014'
const revoked = '00000000-0000-4000-8000-000000000015'
const story = '00000000-0000-4000-8000-000000000021'
const expired = '00000000-0000-4000-8000-000000000022'
const requiredMissions = [
  'complete_profile', 'browse_home', 'browse_discover', 'open_public_profile',
  'follow_creator', 'join_live', 'send_comment', 'view_story',
]

test('First Verse requires own backend evidence and cannot award from legacy credits', async () => {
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
      create table public.creator_stories(
        id uuid primary key, creator_user_id uuid not null, deleted_at timestamptz,
        expires_at timestamptz not null
      );
      create table public.creator_story_views(
        story_id uuid references public.creator_stories(id), viewer_user_id uuid not null,
        viewed_at timestamptz not null default now(), primary key(story_id, viewer_user_id)
      );
      alter table public.creator_story_views enable row level security;
      revoke all on public.creator_story_views from public, anon, authenticated;
      create table public.profiles(id uuid primary key, display_name text, username text, bio text, avatar_url text);
      alter table public.follows enable row level security;
      alter table public.profiles enable row level security;
      create policy read_follows on public.follows for select to authenticated using (true);
      create policy own_follow_deletes on public.follows for delete to authenticated using (follower_id = auth.uid());
      create policy own_profile on public.profiles to authenticated using (id = auth.uid()) with check (id = auth.uid());
      grant select, delete on public.follows to authenticated;
      grant select, update on public.profiles to authenticated;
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
    const prior = await migration('20261203033500_build48_first_verse_activity_evidence.sql')
    await db.exec(prior)
    const previousRpc = prior.match(/CREATE OR REPLACE FUNCTION[\s\S]*?\$function\$;/)[0]
    await db.exec(await migration('20261203020700_build48_private_system_notices.sql'))
    await db.exec(await migration('20261203021300_build48_achievement_notices.sql'))
    if (!process.argv.includes('--without-authority')) {
      await db.exec(await migration('20261203040000_build48_first_verse_authority.sql'))
    }

    const storySql = await migration('20260927_creator_stories_v1.sql')
    const storyRpc = storySql.match(/create or replace function public\.record_creator_story_view[\s\S]*?\$\$;/i)
    assert.ok(storyRpc, 'rehearse actual Story RPC')
    await db.exec(storyRpc[0])
    await db.exec('revoke all on function public.record_creator_story_view(uuid) from public; grant execute on function public.record_creator_story_view(uuid) to authenticated')
    if (!process.argv.includes('--without-automatic-credit') && !process.argv.includes('--without-authority')) {
      await db.exec(await migration('20261203043000_build48_first_verse_automatic_credit.sql'))
    }
    for (const id of [signed, unsigned, staff, eligible, revoked]) {
      await db.query('insert into auth.users values ($1)', [id])
      await db.query('insert into public.beta_program_members(user_id) values ($1)', [id])
    }
    for (const id of [signed, staff, eligible, revoked]) {
      await db.query("insert into public.policy_acceptances(user_id,policy_version,decision) values ($1,'2026-10','accepted')", [id])
    }
    await db.query("insert into public.account_roles(user_id,role) values ($1,'admin')", [staff])

    await db.query("update public.beta_program_members set status='revoked' where user_id=$1", [revoked])
    await db.query("insert into public.creator_stories values ($1,$2,null,now()+interval '1 hour'),($3,$4,null,now()-interval '1 hour')", [story,eligible,expired,unsigned])

    const authenticate = async (id) => {
      await db.exec('reset role')
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id])
      await db.exec('SET ROLE authenticated')
    }
    const status = () => first('select * from public.get_beta_program_status()')
    const record = (mission) => first('select * from public.record_beta_test_mission($1)', [mission])
    const receipts = () => db.query('select event_key, published_at from public.fv_system_user_notices')

    await authenticate(signed)
    for (const mission of [...requiredMissions, 'send_gift', 'cohost_session']) {
      assert.equal((await record(mission)).accepted, false, `no proof for ${mission}`)
    }
    await assert.rejects(db.query("insert into public.fv_first_verse_evidence values ($1,'browse_home',now())", [signed]), {code: '42501'})
    await assert.rejects(db.query("update public.beta_program_members set status='earned'"), {code: '42501'})
    await db.exec('reset role')
    await db.query("select set_config('request.jwt.claim.sub','',false)")
    await db.query("insert into public.beta_test_mission_progress(user_id,mission_key) select $1, unnest($2::text[])", [signed, requiredMissions.filter(key => key !== 'follow_creator')])
    await db.query('insert into public.profiles values ($1,null,null,null,null),($2,null,null,null,null)', [signed,unsigned])
    await db.query('insert into public.follows values ($1,$2)', [signed,unsigned])
    await authenticate(unsigned)
    assert.equal((await record('follow_creator')).accepted, false)
    await db.query('delete from public.follows where follower_id=$1', [signed])
    await db.query("update public.profiles set bio='Not mine' where id=$1", [signed])
    await authenticate(staff)
    assert.equal((await record('complete_profile')).accepted, false)
    await authenticate(signed)
    assert.equal((await record('follow_creator')).accepted, false, 'operator setup is not user activity')
    await db.query('delete from public.follows where follower_id=$1', [signed])
    await db.query("update public.profiles set bio='Updated' where id=$1", [signed])
    assert.equal((await record('complete_profile')).accepted, true)
    assert.equal((await record('follow_creator')).accepted, true, 'a real unfollow is evidence')
    assert.equal((await record('follow_creator')).accepted, true)
    await db.exec('reset role')
    assert.equal((await first('select count(*)::int AS n from public.fv_first_verse_evidence')).n, 2)
    await authenticate(signed)
    assert.equal((await status()).completed_required, 8, 'legacy progress is preserved')
    assert.equal((await status()).badge_unlocked, false, 'legacy credit cannot authorize a new award')
    assert.deepEqual((await receipts()).rows, [])
    assert.equal((await record('view_story')).accepted, false, 'legacy credit is not proof')
    await db.exec('reset role')
    await db.query('insert into public.creator_story_views(story_id,viewer_user_id) values ($1,$2)', [story,signed])
    await authenticate(signed)
    assert.equal((await record('view_story')).accepted, true, 'server-owned story view remains recognized')
    assert.equal((await status()).badge_unlocked, false)
    await db.exec('reset role')
    const beforeRollback = await first('select count(*)::int as n from public.beta_test_mission_progress')
    if (!process.argv.includes('--without-authority')) {
      // Exercise the old function definition inside an isolated transaction,
      // then cancel the rollback. No permissive RPC is left installed.
      await db.exec('begin')
      await db.exec(previousRpc)
      await authenticate(signed)
      assert.equal((await record('browse_home')).accepted, true)
      await db.exec('rollback')
      await authenticate(signed)
      assert.equal((await record('browse_home')).accepted, false)
      await db.exec('reset role')
      assert.deepEqual(await first('select count(*)::int as n from public.beta_test_mission_progress'), beforeRollback)
      await authenticate(signed)
      assert.deepEqual((await receipts()).rows, [], 'rolled-back award and Inbox writes leave no residue')
    }
    if (!process.argv.includes('--without-authority')) {
      await db.exec('reset role')
      await db.query("select set_config('request.jwt.claim.sub','',false)")
      await db.query('insert into public.profiles values ($1,null,null,null,null),($2,null,null,null,null),($3,null,null,null,null)', [eligible,revoked,staff])
      await db.query('insert into public.follows values ($1,$2)', [eligible,unsigned])
      await authenticate(eligible)
      assert.equal((await status()).completed_required, 0)
      await db.query('update public.profiles set display_name=display_name, username=username, bio=bio, avatar_url=avatar_url where id=$1', [eligible])
      assert.equal((await record('complete_profile')).accepted, false, 'saving identical values is not evidence of a profile update')
      assert.equal((await status()).completed_required, 0, 'a no-op cannot automatically earn mission credit')
      await db.exec('begin')
      await db.query("update public.profiles set display_name='Rolled back' where id=$1", [eligible])
      assert.deepEqual((await status()).completed_missions, ['complete_profile'])
      await db.exec('rollback')
      assert.equal((await record('complete_profile')).accepted, false, 'a rolled-back update cannot leave durable proof')
      await db.query("update public.profiles set display_name='Eligible Creator' where id=$1", [eligible])
      assert.deepEqual((await status()).completed_missions, ['complete_profile'], 'profile credit must not need a client retry')
      await db.query('delete from public.follows where follower_id=$1', [eligible])
      assert.equal((await status()).completed_required, 2, 'unfollow counts without a mission call')
      await db.query('select public.record_creator_story_view($1)', [story])
      assert.equal((await status()).completed_required, 2, 'own Story is not credit')
      await assert.rejects(db.query('select public.record_creator_story_view($1)', [expired]), {code: 'P0002'})
      await assert.rejects(db.query('insert into public.creator_story_views(story_id,viewer_user_id) values ($1,$2)', [story,eligible]), {code: '42501'})
      // Load an available Story owned by another creator through the real RPC.
      await db.exec('reset role')
      await db.query("update public.creator_stories set expires_at=now()+interval '1 hour' where id=$1", [expired])
      await authenticate(eligible)
      await db.query('select public.record_creator_story_view($1)', [expired])
      await db.query('select public.record_creator_story_view($1)', [expired])
      assert.deepEqual((await status()).completed_missions, ['complete_profile', 'follow_creator', 'view_story'])
      assert.equal((await status()).badge_unlocked, false)
      assert.deepEqual((await receipts()).rows, [])
      await authenticate(revoked)
      await db.query("update public.profiles set display_name='Revoked' where id=$1", [revoked])
      await db.query('select public.record_creator_story_view($1)', [story])
      await db.exec('reset role')
      assert.equal((await first('select count(*)::int as n from public.beta_test_mission_progress where user_id=$1', [revoked])).n, 0)
    }
  } finally {
    await db.close()
  }
})
