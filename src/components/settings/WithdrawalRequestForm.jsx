import {useRef,useState} from 'react'
import {withdrawalQuote} from '../../services/economy/withdrawalQuote.js'
import {submitWithdrawalRequest} from '../../services/economy/withdrawalRequest.js'
const money=c=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(c/100)
export default function WithdrawalRequestForm({userId,summary,gate,onRefresh}){
  const [amount,setAmount]=useState('')
  const [review,setReview]=useState(false)
  const [busy,setBusy]=useState(false)
  const [notice,setNotice]=useState('')
  const receipt=useRef(null),inFlight=useRef(false)
  const quote=withdrawalQuote(amount,summary,gate)
  const enabled=gate?.requests_enabled===true
  const changeAmount=value=>{if(receipt.current||busy)return;setAmount(value);setReview(false);setNotice('')}
  const confirm=async()=>{
    if(inFlight.current||!review||quote.error)return
    if(!receipt.current)receipt.current={amount:quote.amountCents,key:globalThis.crypto.randomUUID()}
    if(receipt.current.amount!==quote.amountCents)return
    inFlight.current=true;setBusy(true);setNotice('')
    try{
      const result=await submitWithdrawalRequest({userId,amountCents:quote.amountCents,idempotencyKey:receipt.current.key})
      setNotice(result.status==='pending_review'?'Withdrawal requested. Your request is awaiting review.':'Your existing withdrawal request was found. Check withdrawal history.')
      receipt.current=null;setAmount('');setReview(false);onRefresh?.()
    }catch{
      setNotice('Request not confirmed. Check your withdrawal history before retrying. Retrying this amount uses the same request reference.')
    }finally{inFlight.current=false;setBusy(false)}
  }
  if(!enabled)return <button type="button" className="settings-row" disabled><span><b>Withdraw</b><small>Withdrawals are not enabled yet.</small></span></button>
  return <div className="fv-withdrawal-form">
    <label>Withdrawal amount (USD)<input inputMode="decimal" aria-label="Withdrawal amount" value={amount} disabled={busy||Boolean(receipt.current)} onChange={event=>changeAmount(event.target.value)}/></label>
    {quote.error?<p>{quote.error}</p>:review?<div className="settings-list"><div><span>Withdrawal</span><strong>{money(quote.amountCents)}</strong></div><div><span>Your fee</span><strong>{money(quote.feeCents)}</strong></div><div><span>You receive</span><strong>{money(quote.receiveCents)}</strong></div></div>:null}
    {review?<button type="button" className="fv-legal-primary" disabled={busy||Boolean(quote.error)} onClick={confirm}>{busy?'Submitting…':'Confirm withdrawal request'}</button>:<button type="button" className="fv-legal-primary" disabled={Boolean(quote.error)} onClick={()=>setReview(true)}>Review withdrawal</button>}
    {notice&&<p role="status">{notice}</p>}
  </div>
}
