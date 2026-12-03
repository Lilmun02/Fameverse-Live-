import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const uid = (number) => `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`
const migration = (file) => readFile(new URL(`../migrations/${file}`, import.meta.url), 'utf8')

test('creator rankings ignore follows and still use UTC windows', async () => {
  const { PGlite } = await import(process.env.PGLITE_MODULE ?? '@electric-sql/pglite')
  const db = new PGlite()
  try {
    await db.exec(`
      create schema auth;
      create function auth.uid() returns uuid language sql stable as 'select ''${uid(9)}''::uuid';
      create role authenticated;
      create role service_role;
      create table profiles (id uuid primary key, username text, display_name text, avatar_url text);
      create table live_rooms (id uuid primary key, host_user_id uuid);
      create table live_tap_batches (
        room_id uuid, actor_user_id uuid, created_at timestamptz,
        eligible_tap_count integer, raw_tap_count integer
      );
      create table follows (following_id uuid);
      insert into profiles values
        ('${uid(1)}', 'first', 'First', null), ('${uid(2)}', 'second', 'Second', null),
        ('${uid(3)}', 'follow-only', 'Follow Only', null);
      insert into live_rooms values ('${uid(11)}', '${uid(1)}'), ('${uid(12)}', '${uid(2)}');
      set timezone to 'America/Los_Angeles';
      insert into live_tap_batches values
        ('${uid(11)}', '${uid(9)}', date_trunc('day', now() at time zone 'UTC') at time zone 'UTC', 10, 11),
        ('${uid(12)}', '${uid(9)}', date_trunc('day', now() at time zone 'UTC') at time zone 'UTC', 8, 9),
        ('${uid(12)}', '${uid(9)}', (date_trunc('day', now() at time zone 'UTC') at time zone 'UTC') - interval '1 second', 100, 100);
    `)
    const baseline = await migration('20261105_build47_utc_rankings_top100.sql')
    await db.exec(baseline)
    if (!process.env.B48_RANKINGS_BASELINE_ONLY) {
      const candidate = await migration('20261203050000_build48_rankings_follow_isolation.sql')
      await db.exec(baseline.replace('\ndeclare', '\n-- unrelated ranking change\ndeclare'))
      await assert.rejects(db.exec(candidate), /ranking source changed/)
      await db.exec('rollback')
      await db.exec(baseline)
      await db.exec(candidate)
    }

    const load = async (window) => {
      const result = await db.query(
        "select * from public.get_fameverse_rankings_v2('creators', $1, 100)",
        [window],
      )
      return result.rows
    }
    const daily = await load('24h')
    const weekly = await load('7d')
    assert.deepEqual(daily.map(({ username, score }) => [username, Number(score)]), [
      ['first', 10],
      ['second', 8],
    ])
    await db.query('insert into follows values ($1), ($1), ($2)', [uid(2), uid(3)])
    assert.deepEqual(await load('24h'), daily)
    assert.deepEqual(await load('7d'), weekly)
    await db.query('delete from follows where following_id = $1', [uid(2)])
    assert.deepEqual(await load('24h'), daily)
  } finally {
    await db.close()
  }
})
