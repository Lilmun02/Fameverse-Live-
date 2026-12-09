import React,{useEffect,useState,useRef} from 'react';
import {payoutAction} from './us-payout-client.mjs';
const usd=value=>Number.isSafeInteger(value)?(value/100).toLocaleString('en-US',{style:'currency',currency:'USD'}):'—';
export function USWithdrawal({client,user}){
 const [state,setState]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[confirm,setConfirm]=useState(false);
 const pending=useRef(null);
 async function run(body){
  if(pending.current)return;
  const controller=new AbortController();pending.current=controller;setBusy(true);setError('');
  try{
   const result=await payoutAction(client,user.id,body,controller.signal);
   if(controller.signal.aborted)return;
   if(body.action==='onboard'){
    const url=new URL(result.url);
    if(url.protocol!=='https:'||url.hostname!=='connect.stripe.com'||url.username||url.password)throw Error('Invalid bank setup link');
    location.assign(url.href);return;
   }
   if(body.action==='status')setState(result);
   else setState(await payoutAction(client,user.id,{action:'status'},controller.signal));
  }catch(e){
   if(!controller.signal.aborted){setError(e.message||'Payout unavailable');if(body.action!=='status')setState(null);}
  }finally{if(!controller.signal.aborted){pending.current=null;setBusy(false);setConfirm(false);}}
 }
 useEffect(()=>{void run({action:'status'});return()=>{pending.current?.abort();pending.current=null;};},[client,user.id]);
 const r=state?.request;
 return <section className="fv-us-payout">
  <p className="fv-settings-description">USA • USD • Live payouts. Stripe securely handles your bank details and automatic deposits.</p>
  {state?.enabled===false?<p>USA payouts are not enabled for this account.</p>:state?.enabled&&<>
   <p>Withdrawable earnings: <strong>{usd(state.withdrawable_cents)}</strong></p>
   <p>Minimum withdrawal: $25.00</p>
   <p>Bank: {state.bank_ready?'Verified':state.bank_connected?'Verification required':'Not connected'}</p>
   {!state.bank_ready&&<button disabled={busy||(state.onboarding_claimed&&!state.bank_connected)} onClick={()=>run({action:'onboard',confirm:true})}>{state.bank_connected?'Continue Stripe verification':'Connect US bank with Stripe'}</button>}
   {!state.funds_ready&&<p>Platform funds are not yet available for this withdrawal.</p>}
   {r&&<div className="community-message"><strong>{usd(r.amount_cents)}</strong><p>{r.status==='paid'?'Bank payout confirmed':r.status==='approved'?'Reserved — awaiting submission':r.transfer_id?'Transferred to Stripe — awaiting bank payout':'Processing — verification required'}</p>{r.transfer_id&&<small>Transfer: {r.transfer_id}</small>}{r.bank_payout_id&&<small>Bank payout: {r.bank_payout_id}</small>}</div>}
   {state.bank_ready&&state.funds_ready&&(!r&&state.withdrawable_cents>=2500||r?.status==='approved')&&(confirm?<div className="native-edit"><p>Send a real $25.00 withdrawal from cleared earnings to your verified Stripe bank account?</p><button disabled={busy} onClick={()=>run({action:'withdraw',amount_cents:2500,confirm:true})}>Confirm real $25 withdrawal</button><button disabled={busy} className="community-link" onClick={()=>setConfirm(false)}>Cancel</button></div>:<button disabled={busy} onClick={()=>setConfirm(true)}>Withdraw $25.00</button>)}
   {r?.status==='processing'&&r.transfer_id&&<button disabled={busy} onClick={()=>run({action:'reconcile'})}>Check bank payout</button>}
  </>}
  {error&&<p role="alert">{error}</p>}
  <button className="community-link" disabled={busy} onClick={()=>run({action:'status'})}>{busy?'Checking…':'Refresh payout status'}</button>
 </section>;
}
