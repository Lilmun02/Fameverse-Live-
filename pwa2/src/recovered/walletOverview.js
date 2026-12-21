import { auth as supabase } from '../auth.js'
import { walletSummary } from './walletSummary.js'

export async function loadWalletOverview(userId) {
  async function verify() {
    const {data,error} = await supabase.auth.getUser()
    if (error || !userId || data?.user?.id !== userId) throw Error('Account changed')
  }
  await verify()
  const [funding,earnings,history] = await Promise.all([
    supabase.rpc('get_my_coin_funding_breakdown'),
    supabase.rpc('get_creator_payout_summary'),
    supabase.rpc('get_creator_coin_exchange_history',{p_limit:1}),
  ])
  await verify()
  if (funding.error || !Array.isArray(funding.data) || funding.data.length !== 1) throw Error('Wallet unavailable')
  return walletSummary(funding.data[0],
    !earnings.error && Array.isArray(earnings.data) && earnings.data.length === 1 ? earnings.data[0] : null,
    history.error ? null : history.data)
}
