import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {test} from 'node:test'
const {PGlite} = await import(process.env.PGLITE_MODULE ? pathToFileURL(process.env.PGLITE_MODULE) : '@electric-sql/pglite')
const one = '00000000-0000-4000-8000-000000000001'
const two = '00000000-0000-4000-8000-000000000002'
const load = file => readFile(new URL('../../supabase/release-candidates/'+file,import.meta.url),'utf8')
const baseline = await load('first_verse_activity_v2.sql')
test('trusted First Verse evidence intake keeps receipts immutable without changing eligibility',async t=>{
  const db = await PGlite.create()
  t.after(()=>db.close())
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql as $$ select null::uuid $$;
    create table public.daily_open_streaks(user_id uuid primary key,last_day date,run int,best int);
    create table public.beta_program_members(user_id uuid primary key,status text,joined_at timestamptz,badge_unlocked_at timestamptz);
    create table public.policy_acceptances(user_id uuid,policy_version text,decision text);
    create table public.account_roles(user_id uuid,role text);
    create table public.creator_stories(creator_user_id uuid,created_at timestamptz,expires_at timestamptz,deleted_at timestamptz);
  `)
  await db.query('insert into auth.users values ($1),($2)',[one,two])
  await db.exec(baseline)
  if (!process.env.FIRST_VERSE_BASELINE) await db.exec(await load('first_verse_verified_session_receipts.sql'))
  const receipt = (overrides={}) => ({event:'stream:closed-1', interval:'call/participant/connection-1', actor:one,
    role:'host', start:'2026-01-01T01:00:00Z', end:'2026-01-01T01:10:00Z', comments:['comment:1'], likes:[],...overrides})
  const call = (r=receipt()) => db.query(
    'select fv_first_verse_private.accept_closed_interval($1,$2,$3,$4,$5,$6,$7,$8) as recorded',
    [r.event,r.interval,r.actor,r.role,r.start,r.end,r.comments,r.likes])
  await db.exec('set role service_role')
  assert.equal((await call()).rows[0].recorded,true)
  assert.equal((await call()).rows[0].recorded,false)
  await assert.rejects(call(receipt({actor:two})),{code:'23505'})
  await assert.rejects(call(receipt({event:'stream:replayed-close', interval:'call/participant/other'})),{code:'23505'})
  await assert.rejects(call(receipt({event:'stream:second-close',comments:['comment:2']})),{code:'23505'})
  await assert.rejects(call(receipt({event:'stream:future',interval:'future',end:'9999-01-01T00:00:00Z'})),{code:'22023'})
  await assert.rejects(call(receipt({event:'stream:repeat',interval:'repeat',comments:['comment:3','comment:3']})),{code:'22023'})
  for (const [s,expected] of [['00:04:59',299],['00:05:00',300]]) {
    await call(receipt({event:'stream:watch-'+s,interval:'watch-'+s,role:'watch',comments:[],start:'2026-01-01T00:00:00Z',
      end:'2026-01-01T'+s+'Z'}))
    await db.exec("reset role")
    const row=(await db.query('select connected_seconds,eligible_likes from fv_first_verse_private.verified_sessions where provider_session_id=$1',['watch-'+s])).rows[0]
    assert.deepEqual(row,{connected_seconds:expected,eligible_likes:0})
    await db.exec("set role service_role")
  }
  await assert.rejects(db.query(`insert into fv_first_verse_private.verified_sessions values
    ('manual',$1,'host',now(),now(),0,0,0)`,[one]),{code:'42501'})
  await db.exec('reset role; set role authenticated')
  await assert.rejects(call(),{code:'42501'})
  await db.exec('reset role; set role anon')
  await assert.rejects(call(),{code:'42501'})
  await db.exec('reset role')
  assert.equal((await db.query('select count(*)::int as n from public.beta_program_members')).rows[0].n,0)
})
