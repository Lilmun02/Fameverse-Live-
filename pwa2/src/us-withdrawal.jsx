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
   const status=body.action==='status'?result:await payoutAction(client,user.id,{action:'status'},controller.signal);
   if(!controller.signal.aborted)setState(status);
  }catch(e){
   if(!controller.signal.aborted){setError(e.message||'Payout unavailable');setState(null);}
  }finally{if(!controller.signal.aborted){pending.current=null;setBusy(false);setConfirm(false);}}
 }
 useEffect(()=>{void run({action:'status'});return()=>{pending.current?.abort();pending.current=null;};},[client,user.id]);
 const r=state?.request;
 const canWithdraw=state?.enabled===true&&state.bank_ready===true&&state.funds_ready===true&&(!r?Number.isSafeInteger(state.withdrawable_cents)&&state.withdrawable_cents>=2500:r.status==='approved'&&r.amount_cents===2500);
 return <section className="fv-us-payout">
  <p className="fv-settings-description">Withdraw your available earnings to your US bank account.</p>
  {!state&&!error&&<p role="status">Checking withdrawal eligibility…</p>}
  {state&&state.enabled!==true?<p>Withdrawals are not available for this account yet.</p>:state?.enabled===true&&<>
   <p>Available earnings: <strong>{usd(state.withdrawable_cents)}</strong></p>
   <p>Minimum withdrawal: $25.00</p>
   <p>Bank: {state.bank_ready?'Verified':state.bank_connected?'Verification required':'Not connected'}</p>
   {!state.bank_ready&&<button disabled={busy||(state.onboarding_claimed&&!state.bank_connected)} onClick={()=>run({action:'onboard',confirm:true})}>{state.bank_connected?'Continue bank verification':'Connect bank account'}</button>}
   {state.funds_ready!==true&&<p>Stripe has not confirmed sufficient settled funds for withdrawal. Refresh to check availability.</p>}
   {state.funds_ready===true&&state.bank_ready===true&&!r&&Number.isSafeInteger(state.withdrawable_cents)&&state.withdrawable_cents<2500&&<p>At least $25.00 in available earnings is required to withdraw.</p>}
   {r&&<div className="community-message"><strong>{usd(r.amount_cents)}</strong><p>{r.status==='paid'?'Bank payout confirmed':r.status==='approved'?'Ready to withdraw':r.transfer_id?'Bank deposit pending':'Processing — under review'}</p></div>}
   {canWithdraw&&(confirm?<div className="native-edit"><p>Withdraw $25.00 to your verified bank account?</p><button disabled={busy} onClick={()=>run({action:'withdraw',amount_cents:2500,confirm:true})}>Confirm withdrawal</button><button disabled={busy} className="community-link" onClick={()=>setConfirm(false)}>Cancel</button></div>:<button disabled={busy} onClick={()=>setConfirm(true)}>Withdraw $25.00</button>)}
   {r?.status==='processing'&&r.transfer_id&&<button disabled={busy} onClick={()=>run({action:'reconcile'})}>Check withdrawal</button>}
  </>}
  {error&&<p role="alert">{error}</p>}
  <button className="community-link" disabled={busy} onClick={()=>run({action:'status'})}>{busy?'Checking…':'Refresh'}</button>
 </section>;
}
