import { auth as supabase } from '../auth.js'
import {nonnegativeInteger} from './walletSummary.js'

// Settings only. Do not change live gifting or the wallet write contract.
export async function requireSettingsAccount(userId){
  const {data,error}=await supabase.auth.getUser()
  if(error||!userId||data?.user?.id!==userId)throw Error('Account changed')
}
export async function loadSettingsBalance(userId){
  await requireSettingsAccount(userId)
  const {data,error}=await supabase.from('beta_coin_wallets').select('user_id,balance').eq('user_id',userId).maybeSingle()
  if(error)throw error
  await requireSettingsAccount(userId)
  if(!data||data.user_id!==userId)throw Error('Balance unavailable')
  const balance=nonnegativeInteger(data.balance)
  if(balance===null)throw Error('Balance unavailable')
  return balance
}
