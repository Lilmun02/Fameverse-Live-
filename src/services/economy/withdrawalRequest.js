import {supabase} from '../supabase.js'
export async function submitWithdrawalRequest({userId,amountCents,idempotencyKey}){
  const verify=async()=>{
    const {data,error}=await supabase.auth.getUser()
    if(error||!userId||data?.user?.id!==userId)throw Error('Sign in again to continue')
  }
  if(!Number.isSafeInteger(amountCents)||amountCents<2500||!/^[0-9a-f-]{36}$/i.test(idempotencyKey||''))throw Error('Invalid withdrawal request')
  await verify()
  const {data,error}=await supabase.rpc('request_creator_stripe_payout_v2',{p_amount_cents:amountCents,p_idempotency_key:idempotencyKey})
  if(error)throw error
  await verify()
  if(!Array.isArray(data)||data.length!==1||!data[0]?.payout_id||Number(data[0].amount_cents)!==amountCents||!['pending_review','approved','processing','paid','held','rejected','failed','cancelled'].includes(data[0].status))throw Error('Withdrawal request not confirmed')
  return data[0]
}
