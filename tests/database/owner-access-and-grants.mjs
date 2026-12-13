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
    create table public.profiles(id uuid primary key,username text,display_name text,avatar_url text);
    create table public.follows(following_id uuid);
    create table public.live_rooms(id uuid primary key,host_user_id uuid);
    create table public.live_tap_batches(id uuid primary key,room_id uuid,actor_user_id uuid,eligible_tap_count int,raw_tap_count int,created_at timestamptz default now());
    create table public.gift_events(id uuid primary key,sender_user_id uuid,recipient_user_id uuid,quantity integer,created_at timestamptz default now());
    create table public.gift_funding_breakdowns(gift_event_id uuid primary key,cash_backed_coins bigint,promo_coins bigint);

    create table public.beta_feedback(id uuid primary key,user_id uuid,category text,current_screen text,created_at timestamptz default now());
    create table public.creator_verification_requests(user_id uuid primary key,status text,reviewed_at timestamptz,reviewed_by uuid,public_note text,updated_at timestamptz);
    create table public.account_roles(user_id uuid primary key,role text);
    create function auth.jwt() returns jsonb language sql stable as $$select current_setting('test.jwt')::jsonb$$;
    create function auth.uid() returns uuid language sql stable as $$select (auth.jwt()->>'sub')::uuid$$;
    create function public.owner_grant_test_coins(text,integer) returns void language sql as $$select$$;
  `)
  for (const file of ['20261212000001_owner_session_active','20261212000002_owner_test_coin_ledger','20261213000001_owner_cases_audit','20261213000002_owner_case_decisions','20261213000003_owner_rank_reviews']){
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
  const intake='66666666-6666-4666-8666-666666666666'
  await rows("insert into public.beta_feedback(id,user_id,category,current_screen) values($1,$2,'help','web_support')",[intake,other])
  const caseId=(await rows('select id from public.owner_cases where source_feedback_id=$1',[intake]))[0].id
  const decision=async(actor,op,target,k)=> (await rows('select public.owner_apply_control_v1($1,$2,$3,$4,$5) as receipt',
    [actor,k,op,target,note]))[0].receipt
  const uuid=async()=> (await rows('select gen_random_uuid() as id'))[0].id
  await db.exec('set role service_role')
  const reviewKey=await uuid()
  const review=await decision(owner,'review_support',caseId,reviewKey)
  assert.equal(review.recorded,true)
  assert.equal((await decision(owner,'review_support',caseId,reviewKey)).auditId,review.auditId)
  assert.equal((await decision(admin,'resolve_support',caseId,await uuid())).result,'resolved')
  assert.equal((await rows('select status from public.owner_cases where id=$1',[caseId]))[0].status,'resolved')
  await assert.rejects(decision(admin,'resolve_support',caseId,await uuid()),/not found/)
  await assert.rejects(decision(other,'review_support',caseId,await uuid()),/Verified owner/)
  assert.equal((await rows('select count(*)::int as n from public.owner_audit_events where case_id=$1',[caseId]))[0].n,2)
  assert.equal((await rows("select count(*)::int as n from public.owner_audit_events where operation='grant_test_coins'"))[0].n,2)
  await db.exec('reset role')
  const badgeId=await uuid()
  await rows("insert into public.creator_verification_requests values($1,'pending',null,null,null,null)",[badgeId])
  await db.exec('set role service_role')
  const badgeKey=await uuid()
  const badge=await decision(owner,'approve_badge',badgeId,badgeKey)
  assert.equal(badge.result,'verified')
  assert.equal((await decision(owner,'approve_badge',badgeId,badgeKey)).auditId,badge.auditId)
  await db.exec('reset role')
  assert.equal((await rows('select status from public.creator_verification_requests where user_id=$1',[badgeId]))[0].status,'verified')
  // The audit row and badge decision must be atomic even after the underlying
  // content update has succeeded. Force the audit insertion to fail.
  await rows("update public.creator_verification_requests set status='pending',public_note='Existing member-facing note' where user_id=$1",[badgeId])
  await db.exec("alter table public.owner_audit_events add constraint force_audit_failure check (operation <> 'reject_badge')")
  await assert.rejects(decision(owner,'reject_badge',badgeId,await uuid()),/force_audit_failure/)
  const unchanged=(await rows('select status,public_note from public.creator_verification_requests where user_id=$1',[badgeId]))[0]
  assert.deepEqual(unchanged,{status:'pending',public_note:'Existing member-facing note'})
  await db.exec('alter table public.owner_audit_events drop constraint force_audit_failure')
  assert.equal((await decision(admin,'reject_badge',badgeId,await uuid())).result,'rejected')
  assert.equal((await rows('select public_note from public.creator_verification_requests where user_id=$1',[badgeId]))[0].public_note,'Existing member-facing note')
  await assert.rejects(db.exec('truncate public.owner_audit_events cascade'),/immutable/)
  await db.exec('set role authenticated')
  await assert.rejects(rows('select * from public.owner_cases'),/permission denied/)
  await assert.rejects(rows('select * from public.owner_audit_events'),/permission denied/)
  await assert.rejects(decision(owner,'review_support',caseId,reviewKey),/permission denied/)
  await db.exec('reset role')
  await rows("insert into public.profiles(id,username) values($1,'first'),($2,'second')",[owner,admin])
  const room=await uuid(), tap=await uuid(), gift=await uuid(), promo=await uuid()
  await rows('insert into public.live_rooms values($1,$2)',[room,owner])
  await rows('insert into public.live_tap_batches(id,room_id,actor_user_id,eligible_tap_count,raw_tap_count) values($1,$2,$3,3,11)',[tap,room,admin])
  await rows('insert into public.gift_events(id,sender_user_id,recipient_user_id,quantity) values($1,$2,$3,10),($4,$3,$2,999)',[gift,owner,admin,promo])
  await rows('insert into public.gift_funding_breakdowns values($1,35,15),($2,0,500)',[gift,promo])
  const ranking=async(kind,window)=> (await rows('select public.get_fameverse_calendar_report_v1($1,$2,100) as result',[kind,window]))[0].result
  const board=await ranking('supporters','7d')
  assert.equal(board.items.length,1)
  assert.equal(board.items[0].score,35)
  assert.equal(board.items[0].secondary,7)
  assert.equal(new Date(board.nextReset).getUTCDay(),0)
  assert.equal(new Date(board.nextReset).getUTCHours(),0)
  const reviewRank=async(actor,op,target,k)=> (await rows('select public.owner_apply_ranking_review_v1($1,$2,$3,$4,$5) as receipt',[actor,k,op,target,note]))[0].receipt
  const reviewId=await uuid()
  const excluded=await reviewRank(admin,'exclude_gift_entry',gift,reviewId)
  assert.equal((await ranking('supporters','24h')).items.length,0)
  assert.equal((await reviewRank(admin,'exclude_gift_entry',gift,reviewId)).auditId,excluded.auditId)
  await assert.rejects(reviewRank(other,'restore_gift_entry',gift,await uuid()),/Verified owner/)
  await reviewRank(owner,'restore_gift_entry',gift,await uuid())
  assert.equal((await ranking('supporters','all_time')).items[0].score,35)
  assert.equal((await ranking('creators','24h')).items[0].user_id,owner)
  assert.equal((await ranking('pulse','24h')).items[0].score,3)
  await reviewRank(owner,'exclude_tap_entry',tap,await uuid())
  assert.equal((await ranking('pulse','24h')).items.length,0)
  assert.equal((await ranking('creators','24h')).items.length,0)
  assert.equal((await rows('select raw_tap_count from public.live_tap_batches where id=$1',[tap]))[0].raw_tap_count,11)
  await db.exec('set role authenticated')
  await assert.rejects(reviewRank(admin,'restore_tap_entry',tap,await uuid()),/permission denied/)
  await db.exec('reset role')
  console.log('PASS: cash-backed only ranking, proportional mixed-gift tie break, UTC reset, event exclusion, restoration, preserved raw evidence, and direct-client denial.')
  console.log('PASS: isolated migrations, live session checks, exclusive coin grants, support intake/review/resolution, badge decisions, shared immutable audit records, duplicate protection and direct-client denial.')
} finally { await db.close() }
