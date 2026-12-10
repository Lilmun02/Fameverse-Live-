import {verifyOwnerTestReceipt,ownerTestBankState} from './owner-one-dollar-test.mjs';
import {managedAccountPayload,managedLinkPayload} from './stripe-us-payout-v2-managed.mjs';
import {checkUSLivePayout,transferParameters,verifyTransfer,verifiedBankState} from './stripe-us-payout-contract.mjs';
const acct=/^acct_[A-Za-z0-9]+$/,po=/^po_[A-Za-z0-9]+$/,tr=/^tr_[A-Za-z0-9]+$/;

// Reuses existing live Stripe key on the server only. There is no test-mode fallback.
export function createStripePayoutGateway({secret,fetchImpl=fetch}){
  if(typeof secret!=='string'||!/^(?:sk|rk)_live_[A-Za-z0-9]+$/.test(secret))throw Error('Live Stripe key required');
  async function call(path,{body,account,idempotencyKey}={}){
    if(!/^\/(?:v1|v2\/core)\//.test(path)||path.includes('..')||(account&&!acct.test(account)))throw Error('Invalid Stripe route');
    const headers={Authorization:'Bearer '+secret};
    if(account)headers['Stripe-Account']=account;
    if(idempotencyKey)headers['Idempotency-Key']=idempotencyKey;
    const v2=path.startsWith('/v2/core/');
    if(v2)headers['Stripe-Version']='2026-11-18.endive';
    if(body)headers['Content-Type']=v2?'application/json':'application/x-www-form-urlencoded';
    const response=await fetchImpl('https://api.stripe.com'+path,{method:body?'POST':'GET',
      headers,body:body?(v2?JSON.stringify(body):new URLSearchParams(body)):undefined,redirect:'error',signal:AbortSignal.timeout(15000)});
    if(!response.ok){let code='unknown';try{const raw=(await response.json())?.error?.code;if(typeof raw==='string'&&/^[a-z0-9_]{1,100}$/.test(raw))code=raw;}catch{}const requestId=response.headers?.get?.('request-id')||'';console.warn('Payout Stripe API rejected request',path.split('?')[0].replace(/acct_[A-Za-z0-9]+/g,'[account]'),response.status,code,/^req_[A-Za-z0-9]+$/.test(requestId)?requestId:'');throw Error('Stripe request not confirmed');}
    return response.json();
  }
  return {
    account:id=>{if(!acct.test(id))throw Error('Invalid account');return call('/v1/accounts/'+id);},
    balance:()=>call('/v1/balance'),
    async createConnectedAccount(actor,email){
      const body=managedAccountPayload(actor,email);
      const account=await call('/v2/core/accounts',{idempotencyKey:'fv-us-owner-connect-v2-card-'+actor,body});
      if(!acct.test(account?.id||'')||account.livemode!==true||account.identity?.country?.toUpperCase()!=='US'||account.metadata?.fameverse_creator_id!==actor||account.defaults?.responsibilities?.losses_collector!=='stripe'||!account.applied_configurations?.includes('recipient'))throw Error('Account creation not confirmed');
      return account.id;
    },
    async onboardingLink(id,returnUrl){
      const link=await call('/v2/core/account_links',{body:managedLinkPayload(id,returnUrl)});
      const destination=new URL(link.url);
      if(link.livemode!==true||link.account!==id||destination.protocol!=='https:'||!['connect.stripe.com','accounts.stripe.com'].includes(destination.hostname)||destination.username||destination.password)throw Error('Invalid onboarding link');
      return destination.href;
    },
    async submitOwnerTest(request){
      if(request?.path!=='/v1/transfers'||!/^fv-owner-treasury-test-[0-9a-f-]{36}$/i.test(request.idempotencyKey||'')||request.body?.amount!=='100'||request.body?.currency!=='usd'||!acct.test(request.body?.destination||'')||request.body?.['metadata[funding_source]']!=='owner_treasury_test')throw Error('Invalid owner test request');
      return call(request.path,{body:request.body,idempotencyKey:request.idempotencyKey});
    },
    async reconcileOwnerTest(pilot,payoutId){
      if(!tr.test(pilot.transfer_id)||!po.test(payoutId)||!acct.test(pilot.destination))throw Error('Invalid reference');
      const transfer=await call('/v1/transfers/'+pilot.transfer_id);
      verifyOwnerTestReceipt(pilot,transfer);
      const payout=await call('/v1/payouts/'+payoutId,{account:pilot.destination});
      const rows=[];let cursor;
      for(let i=0;i<100;i++){
        const q=new URLSearchParams({payout:payoutId,limit:'100'});
        if(cursor)q.set('starting_after',cursor);
        const page=await call('/v1/balance_transactions?'+q,{account:pilot.destination});
        if(!Array.isArray(page.data))throw Error('Reconciliation unavailable');
        rows.push(...page.data);
        if(!page.has_more)return ownerTestBankState(pilot,transfer,payout,rows,pilot.destination);
        const last=page.data.at(-1)?.id;
        if(!last||last===cursor)throw Error('Reconciliation pagination failed');
        cursor=last;
      }
      throw Error('Reconciliation exceeds review limit');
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
