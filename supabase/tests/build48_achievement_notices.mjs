import { strict as assert } from 'node:assert'
import { readFile } from 'node:fs/promises'

const { PGlite } = await import(process.env.PGLITE_MODULE ?? '@electric-sql/pglite')
const db = new PGlite()
const account = '00000000-0000-4000-8000-000000000001'
const other = '00000000-0000-4000-8000-000000000002'
const script = (name) => readFile(new URL('../migrations/' + name, import.meta.url), 'utf8')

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
    -- Minimal fixture matching the exact deployed recognition key and fields.
    CREATE TABLE public.profile_recognition_awards (
      user_id uuid REFERENCES auth.users(id),
      award_code text,
      awarded_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (user_id, award_code)
    );
  `)
  for (const name of [
    '20260906_add_account_roles.sql',
    '20260927_first_verse_beta_missions.sql',
    '20261105220000_policy_acceptances_review_only.sql',
    '20261203020700_build48_private_system_notices.sql',
  ]) await db.exec(await script(name))
  if (!process.argv.includes('--baseline')) {
    await db.exec(await script('20261203021300_build48_achievement_notices.sql'))
  }

  for (const id of [account, other]) {
    await db.query('INSERT INTO auth.users VALUES ($1)', [id])
    await db.query('INSERT INTO public.beta_program_members(user_id) VALUES ($1)', [id])
  }
  await db.query(
    "INSERT INTO public.policy_acceptances(user_id,policy_version,decision) VALUES ($1,'2026-10','accepted')", [account],
  )

  const promote = (id) => db.query(
    "update public.beta_program_members set status='earned', badge_unlocked_at=now() where user_id=$1", [id],
  )
  const notices = async (id) => (await db.query(
    'select event_key from public.fv_system_user_notices where user_id = $1 order by event_key', [id],
  )).rows.map(row => row.event_key)

  assert.deepEqual(await notices(account), [])
  await promote(other)
  assert.deepEqual(await notices(other), [], 'unsigned promotion does not produce a notice')
  await promote(account)
  await promote(account)
  assert.deepEqual(await notices(account), ['first-verse-earned'], 'award transition creates one private notice')

  for (const code of ['verse_pioneer', 'appreciation']) {
    await db.query('insert into public.profile_recognition_awards(user_id,award_code) values ($1,$2)', [account, code])
  }
  await db.query("delete from public.profile_recognition_awards where user_id=$1 and award_code='appreciation'", [account])
  await db.query("insert into public.profile_recognition_awards(user_id,award_code) values ($1,'appreciation')", [account])
  assert.deepEqual(await notices(account), ['appreciation-awarded', 'first-verse-earned'])
  assert.deepEqual(await notices(other), [])
  console.log('Achievement notices passed: eligible unlock only, durable once per award, no cross-account notice.')
} finally {
  await db.close()
}
