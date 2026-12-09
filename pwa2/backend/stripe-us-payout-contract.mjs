// Server-only contract for automatic USA bank payouts; never creates a bank payout.
const accountId=/^acct_[A-Za-z0-9]+$/;
const requestId=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const money=n=>Number.isSafeInteger(n)&&n>=0;
export function checkUSLivePayout({mode,request,account,balance}){
  if(mode!=='live'||balance?.livemode!==true)throw Error('Live mode required');
  if(!requestId.test(request?.id||'')||request.status!=='approved'||
    request.payout_environment!=='live'||request.is_qa!==false||
    request.payout_provider!=='stripe_connect')throw Error('Approved real payout required');
  if(!money(request.amount_cents)||request.amount_cents<2500)throw Error('Minimum payout is $25');
  if(!accountId.test(account?.id||'')||account.id!==request.payout_recipient||
    account.country!=='US'||account.details_submitted!==true||
    account.payouts_enabled!==true||account.capabilities?.transfers!=='active')
    throw Error('Verified US connected account required');
  if(!['daily','weekly','monthly'].includes(account.settings?.payouts?.schedule?.interval))
    throw Error('Automatic payout schedule required');
  const available=balance.available?.find(row=>row.currency==='usd')?.amount;
  if(!money(available)||available<request.amount_cents)throw Error('Insufficient settled platform funds');
  return {id:request.id,amount:request.amount_cents,destination:account.id,currency:'usd'};
}
export function transferParameters(plan){
  if(!requestId.test(plan?.id||'')||!money(plan.amount)||plan.amount<2500||
    !accountId.test(plan.destination||'')||plan.currency!=='usd')throw Error('Invalid verified payout plan');
  return {path:'/v1/transfers',idempotencyKey:'fv-us-transfer-'+plan.id,body:{
    amount:String(plan.amount),currency:'usd',destination:plan.destination,
    'metadata[fameverse_payout_id]':plan.id
  }};
}
export function verifyTransfer(plan,transfer){
  transferParameters(plan);
  if(!/^tr_[A-Za-z0-9]+$/.test(transfer?.id||'')||transfer.livemode!==true||
    transfer.amount!==plan.amount||transfer.currency!=='usd'||transfer.destination!==plan.destination||
    transfer.reversed!==false||transfer.amount_reversed!==0||
    transfer.metadata?.fameverse_payout_id!==plan.id||
    !/^(py|ch)_[A-Za-z0-9]+$/.test(transfer.destination_payment||''))throw Error('Unverified transfer');
  return {transferId:transfer.id,destinationPayment:transfer.destination_payment};
}
// Automatic payouts can aggregate several transfers; match the actual balance
// transaction source, never assume a payout amount equals this withdrawal.
export function verifiedBankState(plan,transfer,payout,transactions,connectedAccountId){
  let receipt;
  try{receipt=verifyTransfer(plan,transfer);}catch{return 'reconciliation_required';}
  if(connectedAccountId!==plan.destination||!/^po_[A-Za-z0-9]+$/.test(payout?.id||'')||
    payout.livemode!==true||payout.automatic!==true||payout.currency!=='usd'||
    !Array.isArray(transactions))return 'processing';
  const matched=transactions.filter(row=>row.source===receipt.destinationPayment&&
    row.currency==='usd'&&row.amount===plan.amount&&row.net===plan.amount);
  if(matched.length!==1)return 'processing';
  if(payout.status==='paid')return 'paid';
  if(['failed','canceled'].includes(payout.status))return 'reconciliation_required';
  return 'processing';
}
