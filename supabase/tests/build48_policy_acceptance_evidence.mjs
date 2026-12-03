import { strict as assert } from 'node:assert'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'

const { PGlite } = await import(process.env.PGLITE_MODULE ?? '@electric-sql/pglite')
const migration = (name) => readFile(new URL('../migrations/' + name, import.meta.url), 'utf8')
const current = '2026-10'
const next = 'fixture-next-revision'
const user = '00000000-0000-4000-8000-000000000001'
const other = '00000000-0000-4000-8000-000000000002'
const expired = '00000000-0000-4000-8000-000000000003'

test('server preserves same-revision signatures and never carries them across revisions', async () => {
  const db = new PGlite()
  const query = (sql, params) => db.query(sql, params)
  const read = (version) => query(
    'select * from public.get_my_fameverse_policy_status($1)', [version],
  )
  const ownRow = (version) => query(
    'select notice_started_at,decided_at from public.policy_acceptances where policy_version=$1',
    [version],
  )
  const session = async (id) => {
    await query("select set_config('request.jwt.claim.sub',$1,false)", [id])
    await db.exec('set role authenticated;')
  }
  try {
    await db.exec(`
      create role anon; create role authenticated;
      create schema auth;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema auth to authenticated;
    `)
    for (const name of [
      '20261105220000_policy_acceptances_review_only.sql',
      '20261111162228_build47_policy_deadline_no_late_reattempt.sql',
    ]) await db.exec(await migration(name))

    if (!process.argv.includes('--baseline')) {
      await db.exec(await migration('20261203033000_build48_policy_evidence_integrity.sql'))
    }
    for (const id of [user, other, expired]) {
      await query('insert into auth.users values($1)', [id])
    }
    // Seed historic records only in this disposable fixture.
    await db.exec('alter table public.policy_acceptances disable trigger fv_policy_decision_timestamp_before_write')
    await query(`
      insert into public.policy_acceptances(user_id,policy_version,decision,notice_started_at,decided_at)
      values ($1,$3,'accepted','2026-10-01T00:00:00Z','2026-10-02T00:00:00Z'),
             ($2,$3,'declined',now()-interval '11 days',now()-interval '10 days')
    `, [user, expired, current])
    await db.exec('alter table public.policy_acceptances enable trigger fv_policy_decision_timestamp_before_write')

    await session(user)
    const first = (await ownRow(current)).rows[0]
    assert.equal((await read(current)).rows[0].phase, 'accepted')
    assert.deepEqual((await read(next)).rows, [])
    await query(`
      insert into public.policy_acceptances(user_id,policy_version,decision)
      values ($1,$2,'accepted') on conflict (user_id,policy_version)
      do update set decision=excluded.decision
    `, [user, current])
    assert.deepEqual((await ownRow(current)).rows[0], first, 'retry preserves the evidence timestamps')
    await assert.rejects(query(
      'update public.policy_acceptances set policy_version=$1 where policy_version=$2',
      [next, current],
    ), /identity and revision are immutable/)
    assert.equal((await read(current)).rows[0].phase, 'accepted')
    assert.deepEqual((await read(next)).rows, [])
    await query(`
      insert into public.policy_acceptances(user_id,policy_version,decision)
      values ($1,$2,'unsigned') on conflict do nothing
    `, [user, next])
    assert.equal((await read(next)).rows[0].phase, 'notice')
    assert.equal((await ownRow(next)).rows[0].decided_at, null)
    assert.deepEqual((await ownRow(current)).rows[0], first)
    await assert.rejects(query(
      "update public.policy_acceptances set decision='unsigned' where policy_version=$1",
      [current],
    ), /cannot be reset/)

    await session(other)
    assert.deepEqual((await read(current)).rows, [])
    await session(expired)
    await assert.rejects(query(
      "update public.policy_acceptances set decision='accepted' where policy_version=$1",
      [current],
    ), /Policy deadline passed/)
  } finally {
    await db.close()
  }
})
