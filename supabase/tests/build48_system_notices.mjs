import { strict as assert } from 'node:assert'
import { readFile } from 'node:fs/promises'

// The temporary 0.6.1 dependency only runs an in-memory database.
const { PGlite } = await import(process.env.PGLITE_MODULE ?? '@electric-sql/pglite')
const db = new PGlite()
const first = '00000000-0000-4000-8000-000000000001'
const second = '00000000-0000-4000-8000-000000000002'
const table = 'public.fv_system_user_notices'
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
  `)
  for (const id of [first, second]) {
    await db.query('INSERT INTO auth.users VALUES ($1)', [id])
  }
  if (!process.argv.includes('--baseline')) {
    await db.exec(await readFile(new URL(
      '../migrations/20261203020700_build48_private_system_notices.sql', import.meta.url,
    ), 'utf8'))
  }
  await db.exec('SET ROLE service_role')
  for (const id of [first, second]) {
    await db.query(
      `insert into ${table}(user_id,event_key,title,body) values ($1,'first-verse-earned','Test','Private body')`, [id],
    )
  }
  await assert.rejects(db.query(
    `insert into ${table}(user_id,event_key,title,body) values ($1,'first-verse-earned','Repeat','Private body')`, [first],
  ), /duplicate key/)
  await db.exec('RESET ROLE; SET ROLE authenticated;')
  for (const id of [first, second]) {
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id])
    assert.deepEqual((await db.query(`select user_id from ${table}`)).rows, [{ user_id: id }])
  }
  await assert.rejects(db.query(
    `insert into ${table}(user_id,event_key,title,body) values ($1,'forged','Fake','Fake')`, [second],
  ), /permission denied/)
  await assert.rejects(db.query(`update ${table} set body='Changed'`), /permission denied/)
  await assert.rejects(db.query(`delete from ${table}`), /permission denied/)
  await db.exec('RESET ROLE; SET ROLE anon;')
  await assert.rejects(db.query(`select * from ${table}`), /permission denied/)
  console.log('Private system notice checks passed: recipient-only reads, idempotency, and client write isolation.')
} finally {
  await db.close()
}
