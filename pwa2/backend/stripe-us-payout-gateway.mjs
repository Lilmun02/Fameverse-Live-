import {checkUSLivePayout,transferParameters,verifyTransfer,verifiedBankState} from './stripe-us-payout-contract.mjs';
const acct=/^acct_[A-Za-z0-9]+$/,po=/^po_[A-Za-z0-9]+$/,tr=/^tr_[A-Za-z0-9]+$/;

// Reuses existing live Stripe key on the server only. There is no test-mode fallback.
export function createStripePayoutGateway({secret,fetchImpl=fetch}){
  if(typeof secret!=='string'||!/^(?:sk|rk)_live_[A-Za-z0-9]+$/.test(secret))throw Error('Live Stripe key required');
  async function call(path,{body,account,idempotencyKey}={}){
    if(!/^\/v1\//.test(path)||path.includes('..')||(account&&!acct.test(account)))throw Error('Invalid Stripe route');
    const headers={Authorization:'Bearer '+secret};
    if(account)headers['Stripe-Account']=account;
    if(idempotencyKey)headers['Idempotency-Key']=idempotencyKey;
    if(body)headers['Content-Type']='application/x-www-form-urlencoded';
    const response=await fetchImpl('https://api.stripe.com'+path,{method:body?'POST':'GET',
      headers,body:body?new URLSearchParams(body):undefined,redirect:'error',signal:AbortSignal.timeout(15000)});
    if(!response.ok){console.warn('Payout Stripe API rejected request',response.status);throw Error('Stripe request not confirmed');}
    return response.json();
  }
  return {
    account:id=>{if(!acct.test(id))throw Error('Invalid account');return call('/v1/accounts/'+id);},
    balance:()=>call('/v1/balance'),
    async createConnectedAccount(actor){
      if(!/^[0-9a-f-]{36}$/i.test(actor))throw Error('Invalid actor');
      const account=await call('/v1/accounts',{idempotencyKey:'fv-us-owner-connect-'+actor,body:{
        type:'express',country:'US','capabilities[transfers][requested]':'true',
        'metadata[fameverse_creator_id]':actor
      }});
      if(!acct.test(account?.id||'')||account.country!=='US'||account.metadata?.fameverse_creator_id!==actor)throw Error('Account creation not confirmed');
      return account.id;
    },
    async onboardingLink(id,returnUrl){
      if(!acct.test(id))throw Error('Invalid account');
      const url=new URL(returnUrl);
      if(url.protocol!=='https:'||url.username||url.password)throw Error('Invalid return URL');
      const link=await call('/v1/account_links',{body:{account:id,type:'account_onboarding',return_url:url.href,refresh_url:url.href}});
      const destination=new URL(link.url);
      if(destination.protocol!=='https:'||destination.hostname!=='connect.stripe.com'||destination.username||destination.password)throw Error('Invalid onboarding link');
      return destination.href;
    },
    async submit(plan){
      const {path,body,idempotencyKey}=transferParameters(plan);
      const transfer=await call(path,{body,idempotencyKey});
      verifyTransfer(plan,transfer);return transfer;
    },
    async recentAutomaticPayouts(destination){
      if(!acct.test(destination))throw Error('Invalid account');
      const page=await call('/v1/payouts?limit=20',{account:destination});
      if(!Array.isArray(page.data))throw Error('Payout list unavailable');
      return page.data.filter(p=>p.automatic===true&&p.livemode===true&&po.test(p.id)&&['paid','failed','canceled'].includes(p.status)).map(p=>p.id);
    },
    async reconcile(plan,transferId,payoutId){
      if(!tr.test(transferId)||!po.test(payoutId)||!acct.test(plan.destination))throw Error('Invalid reference');
      const transfer=await call('/v1/transfers/'+transferId);
      verifyTransfer(plan,transfer);
      const payout=await call('/v1/payouts/'+payoutId,{account:plan.destination});
      const rows=[];let cursor;
      for(let i=0;i<100;i++){
        const q=new URLSearchParams({payout:payoutId,limit:'100'});
        if(cursor)q.set('starting_after',cursor);
        const page=await call('/v1/balance_transactions?'+q,{account:plan.destination});
        if(!Array.isArray(page.data))throw Error('Reconciliation unavailable');
        rows.push(...page.data);
        if(!page.has_more)return verifiedBankState(plan,transfer,payout,rows,plan.destination);
        const last=page.data.at(-1)?.id;
        if(!last||last===cursor)throw Error('Reconciliation pagination failed');
        cursor=last;
      }
      throw Error('Reconciliation exceeds review limit');
    }
  };
}

// The store must be a trusted server adapter. claim is atomic and one-shot.
// If any response or persistence is uncertain, the reservation stays locked.
export async function submitApprovedWithdrawal({requestId,store,stripe}){
  const request=await store.getApproved(requestId);
  if(!request||request.id!==requestId)throw Error('Approved request not found');
  const [account,balance]=await Promise.all([stripe.account(request.payout_recipient),stripe.balance()]);
  const plan=checkUSLivePayout({mode:'live',request,account,balance});
  if(!await store.claim(plan))throw Error('Payout already claimed or changed');
  try{
    const receipt=verifyTransfer(plan,await stripe.submit(plan));
    await store.saveTransfer(plan,receipt);
    return {status:'processing',stage:'automatic_bank_payout_pending',transferId:receipt.transferId};
  }catch{
    // No automatic retry. A lost response may mean Stripe has already paid.
    return {status:'processing',stage:'reconciliation_required'};
  }
}
