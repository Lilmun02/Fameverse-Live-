import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'

const { PGlite } = await import(process.env.PGLITE_MODULE ?? '@electric-sql/pglite')
const migration = new URL(
  '../../supabase/migrations/20261203022000_build48_system_alert_preferences.sql',
  import.meta.url,
)
const account = '00000000-0000-4000-8000-000000000001'
const other = '00000000-0000-4000-8000-000000000002'
const owner = '00000000-0000-4000-8000-000000000003'
const table = 'public.system_alert_preferences'

test('Build 48 system alerts: default off, own-only reads and durable own writes', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create schema auth;
      create table auth.users (id uuid primary key);
      insert into auth.users values ('${account}'), ('${other}'), ('${owner}');
      create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      grant usage on schema auth to authenticated;
    `)
    await db.exec(await readFile(migration, 'utf8'))

    const signedInAs = async (id) => {
      await db.exec('reset role; set role authenticated')
      await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id])
    }
    const flags = async () => (await db.query(`select opted_in from ${table}`)).rows
    const save = (id, enabled) => db.query(
      `insert into ${table} (user_id, opted_in) values ($1, $2)
       on conflict (user_id) do update set user_id = excluded.user_id, opted_in = excluded.opted_in
       returning user_id, opted_in`,
      [id, enabled],
    )

    await signedInAs(account)
    assert.deepEqual(await flags(), [])
    assert.deepEqual(await flags(), [])
    assert.equal((await save(account, true)).rows[0]?.opted_in, true)
    assert.deepEqual(await flags(), [{ opted_in: true }])

    await signedInAs(other)
    assert.deepEqual(await flags(), [])
    await assert.rejects(save(account, false), /row-level security/)
    await assert.rejects(
      db.query(`insert into ${table} (user_id) values ($1)`, [owner]),
      /row-level security/,
    )
    assert.equal(
      (await db.query(`update ${table} set opted_in = false where user_id = $1`, [account])).affectedRows,
      0,
    )
    const defaultRow = await db.query(
      `insert into ${table} (user_id) values ($1) returning opted_in`,
      [other],
    )
    assert.equal(defaultRow.rows[0]?.opted_in, false)

    await signedInAs(owner)
    assert.deepEqual(await flags(), [])
    await assert.rejects(save(account, false), /row-level security/)

    await signedInAs(account)
    assert.deepEqual(await flags(), [{ opted_in: true }])
    await assert.rejects(
      db.query(`update ${table} set user_id = $1 where user_id = $2`, [owner, account]),
      /row-level security/,
    )
    assert.equal((await save(account, false)).rows[0]?.opted_in, false)
    assert.deepEqual(await flags(), [{ opted_in: false }])

    await db.exec('reset role; set role anon')
    await assert.rejects(flags(), /permission denied/)
    await assert.rejects(save(account, true), /permission denied/)
  } finally {
    await db.close()
  }
})
