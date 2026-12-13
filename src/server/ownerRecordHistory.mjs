// Fixed projections for privileged read-only views. Requests cannot supply a
// table, column expression or arbitrary filter to the service-role client.
const sources = {
  tapEvidence: ['reports','live_tap_batches','id,actor_user_id,room_id,raw_tap_count,eligible_tap_count,classification,created_at','created_at','id'],
  giftEvidence: ['reports','gift_events','id,sender_user_id,recipient_user_id,gift_id,quantity,coins_spent,created_at','created_at','id'],
  excluded: ['reports','owner_ranking_exclusions','event_type,event_id,audit_id','event_id','event_type'],
  earnings: ['finance','creator_earnings_ledger','id,creator_user_id,amount_cents,state,source_type,available_at,created_at','created_at','id'],
  payouts: ['finance','creator_payout_requests','id,creator_user_id,amount_cents,status,payout_provider,provider_status,provider_status_updated_at,payout_environment,is_qa,requested_at,paid_at','requested_at','id'],
  reserves: ['funding','cash_reward_reserve_ledger','id,actor_user_id,event_type,delta_gross_cents,balance_after_gross_cents,note,created_at','created_at','id'],
  coins: ['gifts','coin_funding_ledger','id,user_id,event_type,cash_delta,promo_delta,total_balance_after,gift_event_id,created_at','created_at','id'],
  gifts: ['gifts','gift_funding_breakdowns','gift_event_id,cash_backed_coins,promo_coins,creator_earning_micros,created_at','created_at','gift_event_id'],
  issued: ['gifts','owner_test_coin_grants','id,actor_user_id,recipient_user_id,amount,reason,created_at','created_at','id'],
  policy: ['policy','policy_acceptances','user_id,policy_version,decision,notice_started_at,decided_at','decided_at','user_id','policy_version'],
  broadcasts: ['overview','live_rooms','id,host_user_id,title,status,started_at,ended_at,heartbeat_at','started_at','id'],
  integrity: ['moderation','live_tap_batches','id,actor_user_id,room_id,classification,raw_tap_count,eligible_tap_count,trust_score,created_at','created_at','id'],
}

export async function ownerRecordHistory(getServer,body) {
  const source=Object.hasOwn(sources,body.history) && sources[body.history]
  if (!source || source[0] !== body.section) return [400,{error:'Unknown section record type'}]
  if(body.caseId || body.targetId) return [400,{error:'Clear the record filter to view section history'}]
  if(!Number.isSafeInteger(body.page) || body.page<0 || body.page>200) return [400,{error:'Invalid page'}]
  if(!process.env.SUPABASE_SERVICE_ROLE_KEY) return [503,{error:'Protected record storage unavailable'}]
  const [,table,fields,...order]=source
  let query=getServer().from(table).select(fields,{count:'exact'})
  if(body.history==='integrity') query=query.in('classification',['reduced','rejected'])
  for(const column of order) query=query.order(column,{ascending:false,nullsFirst:false})
  const start=body.page*25
  const {data,error,count}=await query.range(start,start+24)
  if(error || !Array.isArray(data) || !Number.isSafeInteger(count)) return [503,{error:'Could not verify records'}]
  return [200,{authorized:true,section:body.section,history:body.history,fields:fields.split(','),items:data,total:count,page:body.page}]
}
