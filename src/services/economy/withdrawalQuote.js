export function parseWithdrawalCents(input){
  const text=String(input??'').trim()
  if(!/^\d{1,10}(?:\.\d{1,2})?$/.test(text))return null
  const [whole,fraction='']=text.split('.')
  const value=Number(whole)*100+Number(fraction.padEnd(2,'0'))
  return Number.isSafeInteger(value)?value:null
}
export function withdrawalQuote(input,summary,gate){
  const cents=parseWithdrawalCents(input)
  if(!summary||!Number.isSafeInteger(summary.minimum)||!Number.isSafeInteger(summary.available))return {error:'Earnings unavailable'}
  if(cents===null||cents<Math.max(2500,summary.minimum))return {error:'Enter at least $25.00'}
  if(cents>summary.available)return {error:'Amount exceeds your available earnings'}
  if(summary.verified!==true)return {error:'Creator verification required'}
  if(gate?.requests_enabled!==true)return {error:'Withdrawals are not enabled yet'}
  if(gate?.bank_ready!==true)return {error:'Verified bank account required'}
  if(gate?.platform_covers_fees!==true)return {error:'Payout fee terms are not available'}
  return {amountCents:cents,feeCents:0,receiveCents:cents}
}
