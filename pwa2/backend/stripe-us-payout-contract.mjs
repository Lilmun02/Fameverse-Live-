// Server-side payout contract. No network calls or balance mutations here.
// The eventual processor must source every input from authenticated, durable records.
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
  if(account.settings?.payouts?.schedule?.interval!=='manual')throw Error('Controlled payout schedule required');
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

export function bankPayoutParameters(plan,transfer,connectedBalance){
  transferParameters(plan);
  if(!/^tr_[A-Za-z0-9]+$/.test(transfer?.id||'')||transfer.livemode!==true||
    transfer.amount!==plan.amount||transfer.currency!=='usd'||transfer.destination!==plan.destination||
    transfer.reversed!==false||transfer.amount_reversed!==0||
    transfer.metadata?.fameverse_payout_id!==plan.id)throw Error('Verified unreversed transfer required');
  const available=connectedBalance?.available?.find(row=>row.currency==='usd')?.amount;
  if(connectedBalance?.livemode!==true||!money(available)||available<plan.amount)throw Error('Connected funds not available');
  return {path:'/v1/payouts',stripeAccount:plan.destination,idempotencyKey:'fv-us-payout-'+plan.id,body:{
    amount:String(plan.amount),currency:'usd',method:'standard',
    'metadata[fameverse_payout_id]':plan.id,'metadata[fameverse_transfer_id]':transfer.id
  }};
}

// A bank failure after a transfer does not release the Fameverse reservation.
// Reconcile funds on the connected account or reverse the transfer first.
export function verifiedBankState(plan,transferId,payout,connectedAccountId){
  if(connectedAccountId!==plan.destination||!/^po_[A-Za-z0-9]+$/.test(payout?.id||'')||
    payout.livemode!==true||payout.amount!==plan.amount||payout.currency!=='usd'||
    payout.metadata?.fameverse_payout_id!==plan.id||payout.metadata?.fameverse_transfer_id!==transferId)
    return 'processing';
  if(payout.status==='paid')return 'paid';
  if(['failed','canceled'].includes(payout.status))return 'reconciliation_required';
  return 'processing';
}
