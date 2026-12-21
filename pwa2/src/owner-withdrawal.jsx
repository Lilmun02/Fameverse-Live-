import React,{useEffect,useRef,useState} from 'react';
import {payoutAction} from './us-payout-client.mjs';
import {isCeoAccount} from './ceo-accounts.mjs';

// The existing server-side single-use owner reservation is the only authority.
// Display no treasury data or controls for accounts the server does not enable.
export function OwnerWithdrawal({client,user}){
  const [status,setStatus]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[confirm,setConfirm]=useState(false);
  const pending=useRef(null),verified=useRef(false);
  async function run(action){
    if(pending.current)return;
    const controller=new AbortController();pending.current=controller;setBusy(true);setError('');
    try{
      if(action!=='owner_test_status'){
        await payoutAction(client,user.id,action==='owner_test_withdraw'?{action,amount_cents:100,confirm:true}:{action},controller.signal);
      }
      const result=await payoutAction(client,user.id,{action:'owner_test_status'},controller.signal);
      if(controller.signal.aborted)return;
      verified.current=result.enabled===true;
      setStatus(verified.current?result:null);
    }catch{
      if(!controller.signal.aborted){setStatus(null);setError('Owner payout status could not be confirmed. Refresh before retrying.');}
    }finally{
      if(!controller.signal.aborted){pending.current=null;setBusy(false);setConfirm(false);}
    }
  }
  useEffect(()=>{verified.current=false;setStatus(null);void run('owner_test_status');return()=>{pending.current?.abort();pending.current=null;};},[client,user.id]);
  if(!isCeoAccount(user.id)&&!verified.current&&!status)return null;
  const ready=status?.phase==='ready'&&status.amount_cents===100&&status.bank_ready===true&&status.funds_ready===true;
  return <section className="pw-detail fv-owner-withdrawal" aria-label="Owner payout">
    <h2>Owner payout test</h2>
    <p>One-time $1.00 treasury test. Separate from creator earnings.</p>
    {!status&&!error&&<p>{busy?'Checking payout eligibility…':'The payout service has not enabled the $1 treasury test for this account. No transfer can be submitted until the service authorizes it.'}</p>}
    {status&&<>
      <p>Bank: {status.bank_ready===true?'Verified':'Verification required'}</p>
      {status.phase==='bank_paid'?<p>Bank payout confirmed.</p>:status.phase==='transferred'?<p>Bank deposit pending.</p>:status.phase==='reserved'?<p>Transfer under review. Do not submit again.</p>:status.phase==='ready'?<p>{status.funds_ready===true?'Settled funds confirmed.':'Awaiting sufficient settled platform funds.'}</p>:<p>Test unavailable.</p>}
      {ready&&(confirm?<div className="native-edit"><p>Send the one-time $1.00 owner test to your verified bank account?</p><button disabled={busy} onClick={()=>run('owner_test_withdraw')}>Confirm $1.00 owner payout</button><button disabled={busy} className="community-link" onClick={()=>setConfirm(false)}>Cancel</button></div>:<button disabled={busy} onClick={()=>setConfirm(true)}>Withdraw $1.00 owner test</button>)}
      {status.phase==='transferred'&&<button disabled={busy} onClick={()=>run('owner_test_reconcile')}>Check owner payout</button>}
    </>}
    {error&&<p role="alert">{error}</p>}
    <button className="community-link" disabled={busy} onClick={()=>run('owner_test_status')}>{busy?'Checking…':'Refresh owner payout'}</button>
  </section>;
}
