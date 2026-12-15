import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {test} from 'node:test'
import {createHmac} from 'node:crypto'
import {decodeStreamBoundary,reconcileStreamInterval} from '../../scripts/lib/first-verse-stream.mjs'
const {PGlite} = await import(process.env.PGLITE_MODULE ? pathToFileURL(process.env.PGLITE_MODULE) : '@electric-sql/pglite')
const one = '00000000-0000-4000-8000-000000000001'
const two = '00000000-0000-4000-8000-000000000002'
const load = file => readFile(new URL('../../supabase/release-candidates/'+file,import.meta.url),'utf8')
const baseline = await load('first_verse_activity_v2.sql')
test('trusted First Verse evidence intake keeps receipts immutable without changing eligibility',async t=>{
  const db = await PGlite.create()
  t.after(()=>db.close())
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    alter default privileges grant all on tables to service_role;
    create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    create table public.daily_open_streaks(user_id uuid primary key,last_day date,run int,best int);
    create table public.beta_program_members(user_id uuid primary key,status text,joined_at timestamptz,badge_unlocked_at timestamptz);
    create table public.policy_acceptances(user_id uuid,policy_version text,decision text);
    create table public.account_roles(user_id uuid,role text);
    create table public.creator_stories(id uuid primary key,creator_user_id uuid,created_at timestamptz,expires_at timestamptz,deleted_at timestamptz);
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
  const callCid='livestream:isolated'; const callSessionId='session-isolated'
  const startedAt='2026-01-01T02:01:00Z'; const endedAt='2026-01-01T02:06:00Z'
  const joinedAt='2026-01-01T02:00:00Z'; const secret='synthetic-isolated-key'
  const provider=(type,created_at)=>{
    const body=Buffer.from(JSON.stringify({type,created_at,call_cid:callCid,session_id:callSessionId,duration_seconds:360,
      participant:{user:{id:one},user_session_id:'connection-isolated',joined_at:joinedAt}}))
    return decodeStreamBoundary(body,createHmac('sha256',secret).update(body).digest('hex'),secret)
  }
  const normalized=reconcileStreamInterval(
    provider('call.session_participant_joined',joinedAt),
    provider('call.session_participant_left',endedAt),
    {callCid,callSessionId,userId:one,providerConnectionId:'connection-isolated',role:'watch',transport:'rtc',startedAt,endedAt})
  const candidate=receipt({event:normalized.intervalId,interval:normalized.intervalId,actor:normalized.userId,
    role:normalized.role,start:normalized.startedAt,end:normalized.endedAt,comments:[]})
  assert.equal((await call(candidate)).rows[0].recorded,true)
  assert.equal((await call(candidate)).rows[0].recorded,false)
  await db.exec('reset role')
  assert.deepEqual((await db.query('select connected_seconds,eligible_likes from fv_first_verse_private.verified_sessions where provider_session_id=$1',
    [normalized.intervalId])).rows,[{connected_seconds:300,eligible_likes:0}])
  await db.exec('set role service_role')
  await assert.rejects(db.query(`insert into fv_first_verse_private.verified_sessions values
    ('manual',$1,'host',now(),now(),0,0,0)`,[one]),{code:'42501'})
  // Model hosted service-role defaults and BYPASSRLS: ACLs, not RLS, must deny writes.
  for (const statement of [
    `update fv_first_verse_private.verified_sessions set connected_seconds=0`,
    `delete from fv_first_verse_private.verified_sessions`,
    `truncate fv_first_verse_private.verified_sessions`,
    `insert into fv_first_verse_private.open_days(user_id,day_utc) values ('${one}',current_date)`,
    `update fv_first_verse_private.open_days set day_utc=current_date`,
    `delete from fv_first_verse_private.open_days`,
    `truncate fv_first_verse_private.open_days`,
  ]) await assert.rejects(db.query(statement),{code:'42501'})
  assert.ok((await db.query('select count(*)::int as n from fv_first_verse_private.verified_sessions')).rows[0].n > 0)
  await db.exec('reset role; set role authenticated')
  await assert.rejects(call(),{code:'42501'})
  await db.exec('reset role; set role anon')
  await assert.rejects(call(),{code:'42501'})
  await db.exec('reset role')
  assert.equal((await db.query('select count(*)::int as n from public.beta_program_members')).rows[0].n,0)
  await db.query("insert into public.beta_program_members values ($1,'active','2026-01-01',null)",[two])
  await db.query("insert into public.policy_acceptances values ($1,'2026-10','accepted')",[two])
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[two])
  for (const [seconds,expected] of [[299,false],[300,true]]) {
    await db.exec('set role service_role')
    await call(receipt({event:'no-likes:'+seconds,interval:'no-likes:'+seconds,actor:two,role:'watch',comments:[],
      start:'2026-01-02T00:00:00Z',end:new Date(Date.UTC(2026,0,2,0,0,seconds)).toISOString()}))
    await db.exec('reset role; set role authenticated')
    const {completed_missions,badge_unlocked}=(await db.query('select * from public.get_first_verse_activity_status_v2()')).rows[0]
    assert.equal(completed_missions.includes('watch_5_likes_10'),expected)
    assert.equal(badge_unlocked,false)
    await db.exec('reset role')
  }

  // Four deliberately non-consecutive fixture days precede the real RPC call.
  await db.query(`insert into fv_first_verse_private.open_days(user_id,day_utc,opened_at)
    select $1,(statement_timestamp() at time zone 'UTC')::date-offset_days,statement_timestamp()-offset_days*interval '1 day'
    from unnest(array[1,3,6,9]) q(offset_days)`, [two])
  const completed = async () =>
    (await db.query('select completed_missions from public.get_first_verse_activity_status_v2()')).rows[0].completed_missions
  await db.exec("set role authenticated; set time zone 'Pacific/Honolulu'")
  assert.equal((await completed()).includes('open_5_days'),false)
  await db.exec('select public.record_daily_open(); select public.record_daily_open()')
  await db.exec("set time zone 'Pacific/Kiritimati'; select public.record_daily_open()")
  assert.equal((await completed()).includes('open_5_days'),true)
  await db.exec('reset role')
  const {total,utc_matches}=(await db.query(`select count(*)::int as total,
    count(*) filter(where day_utc=(statement_timestamp() at time zone 'UTC')::date)::int as utc_matches
    from fv_first_verse_private.open_days where user_id=$1`,[two])).rows[0]
  assert.deepEqual({total,utc_matches},{total:5,utc_matches:1})

})
