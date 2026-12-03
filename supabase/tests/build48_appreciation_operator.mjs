import { strict as assert } from 'node:assert'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'

const { PGlite } = await import(process.env.PGLITE_MODULE ?? '@electric-sql/pglite')
const migration = name => readFile(new URL('../migrations/' + name, import.meta.url), 'utf8')
const previousApproval = 'Thank you for supporting Fameverse. You have been awarded the Appreciation Badge.'
const newApproval = previousApproval + ' Complete your First Verse progression to unlock its separate badge.'
const operatorName = 'public.fv_record_appreciation_award(uuid,text)'
const recipient = '00000000-0000-4000-8000-000000000031'
const other = '00000000-0000-4000-8000-000000000032'
const rollbackRecipient = '00000000-0000-4000-8000-000000000034'
const unknown = '00000000-0000-4000-8000-000000000033'

test('Appreciation uses explicit private authorization, one award and one recipient notice', async () => {
  const db = new PGlite()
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
      CREATE TABLE public.profiles(id uuid PRIMARY KEY REFERENCES auth.users(id));
      CREATE TABLE public.profile_recognition_awards (
        user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
        award_code text NOT NULL CHECK (award_code ~ '^[a-z0-9_]{3,64}$'),
        awarded_at timestamptz NOT NULL DEFAULT now(),
        awarded_by text NOT NULL DEFAULT 'fameverse_owner',
        note text, PRIMARY KEY (user_id, award_code)
      );
      ALTER TABLE public.profile_recognition_awards ENABLE ROW LEVEL SECURITY;
      REVOKE ALL ON public.profile_recognition_awards FROM PUBLIC, anon, authenticated;
      GRANT SELECT ON public.profile_recognition_awards TO authenticated;
      GRANT ALL ON public.profile_recognition_awards TO service_role;
      CREATE POLICY profile_recognition_awards_read ON public.profile_recognition_awards
        FOR SELECT TO authenticated USING (true);
    `)
    for (const name of [
      '20260906_add_account_roles.sql',
      '20260927_first_verse_beta_missions.sql',
      '20261105220000_policy_acceptances_review_only.sql',
      '20261203020700_build48_private_system_notices.sql',
      '20261203021300_build48_achievement_notices.sql',
    ]) await db.exec(await migration(name))
    for (const id of [recipient, other, unknown, rollbackRecipient]) await db.query('INSERT INTO auth.users VALUES ($1)', [id])
    for (const id of [recipient, other, rollbackRecipient]) await db.query('INSERT INTO public.profiles VALUES ($1)', [id])
    await db.query("insert into public.profile_recognition_awards (user_id, award_code) values ($1, 'appreciation')", [other])

    if (!process.argv.includes('--baseline')) {
      await db.exec(await migration('20261203034500_build48_appreciation_operator.sql'))
    }

    const grant = async (id, ref) => (
      await db.query('select public.fv_record_appreciation_award($1,$2) as inserted', [id, ref])
    ).rows[0].inserted
    const rows = async sql => (await db.query(sql)).rows
    const count = async relation => Number((await rows('select count(*) from ' + relation))[0].count)
    const asRecipient = async id => {
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id])
      await db.exec('SET ROLE authenticated')
    }

    for (const role of ['anon', 'authenticated', 'service_role']) {
      await db.exec('SET ROLE ' + role)
      await assert.rejects(grant(recipient, 'TEST-003'), { code: '42501' })
      await assert.rejects(count('public.fv_appreciation_award_audit'), { code: '42501' })
      if (role !== 'service_role') {
        await assert.rejects(
          db.query("insert into public.profile_recognition_awards (user_id, award_code) values ($1, 'appreciation')", [recipient]),
          { code: '42501' },
        )
      }
      await db.exec('RESET ROLE')
    }

    await assert.rejects(grant(recipient, ' '), { code: '22023' })
    await assert.rejects(grant(unknown, 'TEST-003'), { code: '23503' })
    assert.equal(await count('public.fv_appreciation_award_audit'), 0)
    await db.exec('ALTER TABLE public.profile_recognition_awards DISABLE TRIGGER fv_appreciation_awarded_notice')
    await assert.rejects(grant(recipient, 'TEST-003'), /appreciation receipt unavailable/)
    assert.equal(await count('public.profile_recognition_awards'), 1, 'failed receipt rolls back the new award')
    assert.equal(await count('public.fv_appreciation_award_audit'), 0, 'failed receipt also leaves no audit record')
    await db.query("insert into public.fv_system_user_notices(user_id,event_key,title,body,published_at) values ($1,'appreciation-awarded','Old','Historical receipt', now())", [recipient])
    const priorReceipt = await rows(`select id, body, published_at from public.fv_system_user_notices where user_id = '${recipient}'`)
    await assert.rejects(grant(recipient, 'TEST-003'), /appreciation receipt unavailable/, 'a stale receipt cannot satisfy the disabled trigger')
    await db.exec('ALTER TABLE public.profile_recognition_awards ENABLE TRIGGER fv_appreciation_awarded_notice')
    await assert.rejects(grant(recipient, 'TEST-003'), /appreciation receipt unavailable/, 'a unique-key collision is not a fresh receipt')
    assert.equal(await count('public.profile_recognition_awards'), 1)
    assert.equal(await count('public.fv_appreciation_award_audit'), 0)
    assert.deepEqual(await rows(`select id, body, published_at from public.fv_system_user_notices where user_id = '${recipient}'`), priorReceipt)
    // Remove only the synthetic bad receipt to continue testing normal behavior.
    await db.query('delete from public.fv_system_user_notices where user_id=$1', [recipient])
    assert.equal(await grant(other, 'TEST-003-LEGACY'), false, 'old awards are untouched and not attributed to new approval')
    assert.equal(await grant(recipient, 'TEST-003'), true)
    assert.equal(await grant(recipient, 'TEST-003-RETRY'), false)
    assert.deepEqual(await rows('select user_id, approval_reference from public.fv_appreciation_award_audit'), [
      { user_id: recipient, approval_reference: 'TEST-003' },
    ])
    assert.equal(await count('public.beta_test_mission_progress'), 0)
    assert.equal(await count('public.beta_program_members'), 0)

    await asRecipient(recipient)
    assert.deepEqual(await rows('select event_key, body from public.fv_system_user_notices'), [{ event_key: 'appreciation-awarded', body: newApproval }])
    assert.deepEqual(await rows("select note from public.profile_recognition_awards where award_code='appreciation'"), [
      { note: null }, { note: null },
    ])
    await db.exec('RESET ROLE')
    await asRecipient(other)
    assert.deepEqual(await rows('select user_id, body from public.fv_system_user_notices'), [{ user_id: other, body: previousApproval }], 'historical Inbox copy is not rewritten')
    await db.exec('RESET ROLE')

    // Roll back entry-point only: awards and audit/notice records stay intact.
    const prior = await migration('20261203021300_build48_achievement_notices.sql')
    const priorBody = prior.match(/create function public[.]fv_queue_appreciation_awarded_notice[(][)][\s\S]*?[$]function[$];/)[0]
    for (let attempt = 0; attempt < 2; attempt++) {
      await db.exec('DROP FUNCTION IF EXISTS ' + operatorName)
      await db.exec(priorBody.replace('create function', 'create or replace function'))
    }
    await assert.rejects(grant(recipient, 'TEST-003'), { code: '42883' })
    assert.equal(await count('public.profile_recognition_awards'), 2)
    assert.equal(await count('public.fv_system_user_notices'), 2)
    assert.equal(await count('public.fv_appreciation_award_audit'), 1)
    await db.query("insert into public.profile_recognition_awards (user_id, award_code) values ($1, 'appreciation')", [rollbackRecipient])
    await asRecipient(rollbackRecipient)
    assert.deepEqual(await rows('select body from public.fv_system_user_notices'), [{ body: previousApproval }])
    await db.exec('RESET ROLE')
    await asRecipient(recipient)
    assert.deepEqual(await rows('select body from public.fv_system_user_notices'), [{ body: newApproval }], 'rollback leaves delivered copy intact')
    await db.exec('RESET ROLE')
  } finally {
    await db.close()
  }
})
