import {supabase} from '../supabase.js'
import {nonnegativeInteger} from './walletSummary.js'

export async function loadWithdrawalRecords(userId) {
  const verify=async()=>{
    const {data,error}=await supabase.auth.getUser()
    if(error||!userId||data?.user?.id!==userId)throw Error('Account changed')
  }
  await verify()
  const [summary,history,gate]=await Promise.all([
    supabase.rpc('get_creator_payout_summary'),
    supabase.rpc('get_creator_payout_requests_v2',{p_limit:100}),
    supabase.rpc('get_creator_stripe_withdrawal_gate_v2')
  ])
  await verify()
  const row=!summary.error&&Array.isArray(summary.data)&&summary.data.length===1?summary.data[0]:null
  return {
    gate:!gate.error&&Array.isArray(gate.data)&&gate.data.length===1?gate.data[0]:null,
    summary:row?{available:nonnegativeInteger(row.withdrawable_cents),pending:nonnegativeInteger(row.pending_cents),reserved:nonnegativeInteger(row.reserved_cents),paid:nonnegativeInteger(row.paid_cents),minimum:nonnegativeInteger(row.minimum_payout_cents),verified:row.verification_status==='verified'}:null,
    history:!history.error&&Array.isArray(history.data)?history.data.filter(x=>x?.is_qa===false&&x.payout_environment==='live').map(x=>({id:x.payout_id,amount:nonnegativeInteger(x.amount_cents),status:x.status,date:x.requested_at})):null
  }
}
