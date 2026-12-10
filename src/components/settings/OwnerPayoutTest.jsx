import {useEffect,useRef,useState} from 'react'
import {supabase} from '../../services/supabase.js'

export default function OwnerPayoutTest({userId}){
 const [status,setStatus]=useState(null),[busy,setBusy]=useState(false),[confirm,setConfirm]=useState(false),[notice,setNotice]=useState('')
 const mounted=useRef(false),locked=useRef(false)
 async function request(action,extra={}){
  const {data:auth,error:authError}=await supabase.auth.getUser()
  if(authError||auth?.user?.id!==userId)throw Error('Account changed')
  const {data,error}=await supabase.functions.invoke('stripe-us-payout',{body:{action,...extra}})
  if(error||!data)throw Error('Operation not confirmed')
  return data
 }
 useEffect(()=>{
  mounted.current=true
  request('owner_test_status').then(v=>{if(mounted.current)setStatus(v)}).catch(()=>{})
  return()=>{mounted.current=false}
 },[userId])
 async function run(action){
  if(locked.current)return
  locked.current=true;setBusy(true);setNotice('');setConfirm(false)
  try{
    if(action!=='owner_test_status'){
      const result=await request(action,action==='owner_test_withdraw'?{amount_cents:100,confirm:true}:{})
      if(mounted.current)setNotice(result.status==='paid'?'Bank payout confirmed by Stripe.':result.stage==='reconciliation_required'?'Request requires reconciliation. Do not submit again.':'Transfer submitted or bank payout processing.')
    }
    const value=await request('owner_test_status')
    if(mounted.current)setStatus(value)
  }catch{
    if(mounted.current){setNotice('Operation not confirmed. Refresh status before doing anything else.');setStatus(s=>s?{...s,phase:'unknown'}:null)}
  }finally{locked.current=false;if(mounted.current)setBusy(false)}
 }
 if(status?.enabled!==true)return null
 const ready=status.phase==='ready'&&status.bank_ready===true&&status.funds_ready===true
 return <div className="settings-info-card" role="region" aria-label="Owner payout test">
   <b>One-time owner payout test</b>
   <h2>$1.00</h2>
   <p>Platform-funded test only. Not creator earnings. The regular $25 minimum is unchanged.</p>
   {status.phase==='ready'&&!status.funds_ready&&<p>Waiting for settled platform funds.</p>}
   {status.phase==='ready'&&!status.bank_ready&&<p>Bank verification or automatic payout schedule required.</p>}
   {status.phase==='reserved'&&<p>Transfer requires reconciliation. A second transfer cannot be requested.</p>}
   {status.phase==='transferred'&&<p>Stripe transfer recorded. Waiting for bank settlement.</p>}
   {status.phase==='bank_paid'&&<p>Bank payout confirmed. Test complete.</p>}
   {ready&&!confirm&&<button type="button" className="settings-row" disabled={busy} onClick={()=>setConfirm(true)}>Withdraw $1.00</button>}
   {ready&&confirm&&<div><p>Authorize one real $1.00 transfer from Fameverse to your verified account?</p><button type="button" className="settings-row" disabled={busy} onClick={()=>run('owner_test_withdraw')}>Confirm $1.00 withdrawal</button><button type="button" className="account-back" onClick={()=>setConfirm(false)}>Cancel</button></div>}
   {status.phase==='transferred'&&<button type="button" className="settings-row" disabled={busy} onClick={()=>run('owner_test_reconcile')}>Check bank payout</button>}
   {notice&&<p role="status">{notice}</p>}
   <button type="button" className="account-back" disabled={busy} onClick={()=>run('owner_test_status')}>Refresh test status</button>
 </div>
}
