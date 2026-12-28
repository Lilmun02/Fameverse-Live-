import { walletSummary } from './walletSummary.js'
import {boundedSettingsRead} from '../settings-read.mjs'

export async function loadWalletOverview(supabase,userId,{onProgress,signal}={}) {
  async function verify() {
    if(signal?.aborted)throw Error('Wallet request cancelled')
    const {data,error} = await boundedSettingsRead(()=>supabase.auth.getUser(),signal)
    if (error || signal?.aborted || !userId || data?.user?.id !== userId) throw Error('Account changed')
  }
  await verify()
  const reads = [
    supabase.rpc('get_my_coin_funding_breakdown'),
    supabase.rpc('get_creator_payout_summary'),
    supabase.rpc('get_creator_coin_exchange_history',{p_limit:1}),
  ]
  const results = []
  function overview(){
    const [funding,earnings,history]=results
    if (!funding || funding.error || !Array.isArray(funding.data) || funding.data.length !== 1) throw Error('Wallet unavailable')
    // Pending exchange history remains unknown; never call the combined cash bucket purchased coins.
    return walletSummary(funding.data[0],
      earnings && !earnings.error && Array.isArray(earnings.data) && earnings.data.length === 1 ? earnings.data[0] : null,
      history?.error ? null : history?.data)
  }
  let finished=false
  try {
    await Promise.all(reads.map(async(read,index)=>{
      try{results[index]=await boundedSettingsRead(child=>typeof read.abortSignal==='function'?read.abortSignal(child):read,signal)}catch{results[index]=null}
      // Funding remains the mandatory balance proof. Optional reads can update
      // the verified overview without holding up already confirmed fields.
      if(onProgress&&!finished&&results[0]!==undefined){
        await verify()
        if(!finished&&!signal?.aborted)onProgress(overview())
      }
    }))
    await verify()
    return overview()
  }finally{finished=true}
}
