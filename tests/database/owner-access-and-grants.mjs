// Run against an in-memory PostgreSQL engine. The argument is the path to
// @electric-sql/pglite's dist/index.js. There is no connection to a hosted DB.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'

const {PGlite} = await import(pathToFileURL(process.argv[2]))
const db = new PGlite()
const owner = '11111111-1111-4111-8111-111111111111'
const admin = '22222222-2222-4222-8222-222222222222'
const other = '33333333-3333-4333-8333-333333333333'
const key = '44444444-4444-4444-8444-444444444444'
const sid = '55555555-5555-4555-8555-555555555555'
const note = 'Verified owner coin grant test.'
const rows = async (sql,args=[]) => (await db.query(sql,args)).rows
try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key);
    create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
    create table public.account_roles(user_id uuid primary key,role text);
    create function auth.jwt() returns jsonb language sql stable as $$select current_setting('test.jwt')::jsonb$$;
    create function auth.uid() returns uuid language sql stable as $$select (auth.jwt()->>'sub')::uuid$$;
    create function public.owner_grant_test_coins(text,integer) returns void language sql as $$select$$;
  `)
  for (const file of ['20261212_owner_session_active','20261212_owner_test_coin_ledger']){
    await db.exec(await readFile(new URL('../../supabase/migrations/'+file+'.sql',import.meta.url),'utf8'))
  }
  for(const id of [owner,admin,other]){
    await rows('insert into auth.users values($1)',[id])
    await rows("insert into public.account_roles values($1,'owner')",[id])
  }
  await rows("insert into public.owner_command_principals values('owner',$1),('admin',$2)",[owner,admin])
  await rows('insert into auth.sessions values($1,$2,null)',[sid,owner])
  const active=async(age,method='password')=>{
    const jwt={sub:owner,session_id:sid,amr:[{method,timestamp:Math.floor(Date.now()/1000)-age}]}
    await rows("select set_config('test.jwt',$1,false)",[JSON.stringify(jwt)])
    return (await rows('select public.owner_session_active_v1(true) as active'))[0].active
  }
  assert.equal(await active(5),true)
  assert.equal(await active(301),false)
  assert.equal(await active(3,'otp'),false)
  await rows('delete from auth.sessions where id=$1',[sid])
  assert.equal(await active(1),false)
  const grant=async(actor,recipient,k,amount)=> (await rows(
    'select public.owner_issue_test_coins_v1($1,$2,$3,$4,$5) as receipt',[actor,recipient,k,amount,note]))[0].receipt
  await db.exec('set role service_role')
  const first=await grant(owner,admin,key,5)
  assert.equal(first.replayed,false)
  const replay=await grant(owner,admin,key,5)
  assert.equal(replay.replayed,true)
  assert.equal(replay.auditId,first.auditId)
  await assert.rejects(grant(owner,admin,key,6),/conflict/)
  await assert.rejects(grant(other,admin,key,5),/Unauthorized/)
  await assert.rejects(grant(owner,other,key,5),/Unauthorized/)
  await assert.rejects(grant(owner,admin,key,0),/Invalid/)
  const reverse=await grant(admin,owner,sid,8)
  assert.equal(reverse.targetId,owner)
  assert.equal(reverse.actorId,admin)
  assert.equal((await rows('select count(*)::integer as n from public.owner_test_coin_grants'))[0].n,2)
  await assert.rejects(db.exec('delete from public.owner_test_coin_grants'),/permission denied/)
  await db.exec('reset role')
  await assert.rejects(db.exec('truncate public.owner_test_coin_grants'),/permanent/)
  await assert.rejects(db.exec('update public.owner_test_coin_grants set amount=100'),/permanent/)
  for (const role of ['anon','authenticated']){
    await db.exec('set role '+role)
    await assert.rejects(grant(owner,admin,key,5),/permission denied/)
    await assert.rejects(rows("select public.owner_grant_test_coins('admin',10)"),/permission denied/)
    await assert.rejects(rows('select * from public.owner_test_coin_grants'),/permission denied/)
    await db.exec('reset role')
  }
  console.log('PASS: both migrations executed. Verified session freshness/revocation, both CEO actors, non-CEO denial, durable replay, payload conflict, immutable issuance, and denial of direct client and legacy grants.')
} finally { await db.close() }
