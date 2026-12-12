import { useEffect, useRef, useState } from 'react'
import { isOwnerUuid } from '../../services/ownerCommandReceipt.js'

export default function OwnerTestCoinForm({actorId, token, recipients, isCurrent, onLock}) {
  const storageKey = 'fv-owner-test-grant-' + actorId
  const [target,setTarget] = useState(actorId)
  const [amount,setAmount] = useState('')
  const [reason,setReason] = useState('')
  const [message,setMessage] = useState('')
  const [busy,setBusy] = useState(false)
  const inflight = useRef(null)
  useEffect(() => () => {inflight.current?.abort();inflight.current=null}, [token])
  if (!isOwnerUuid(actorId) || !Array.isArray(recipients) || recipients.length !== 2 ||
      !recipients.includes(actorId) || !recipients.every(isOwnerUuid)) return null

  const submit = async lookup => {
    if (inflight.current || !isCurrent()) return
    if (!lookup && !window.confirm('Issue ' + amount + ' noncash test coins and record this grant?')) return
    if (!isCurrent()) return
    const controller = new AbortController()
    inflight.current = controller
    setBusy(true)
    setMessage('')
    try {
      let key = sessionStorage.getItem(storageKey)
      if (!key && lookup) {setMessage('No pending grant in this tab.');return}
      if (!key) {
        key = window.crypto.randomUUID()
        sessionStorage.setItem(storageKey,key)
      }
      const request = lookup ? {action:'grant_status',idempotencyKey:key} : {
        action:'execute_action',operation:'grant_test_coins',targetId:target,amount:Number(amount),
        reason,confirmed:true,idempotencyKey:key,
      }
      if (!isCurrent()) return
      const response = await fetch('/api/owner/console',{method:'POST',cache:'no-store',credentials:'same-origin',
        signal:controller.signal,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:JSON.stringify(request)})
      if (inflight.current !== controller || !isCurrent()) return
      if ([401,403].includes(response.status)) {onLock();return}
      const data = await response.json()
      if (inflight.current !== controller || !isCurrent()) return
      if (!response.ok || data?.authorized !== true || data.error != null || data.applied !== true ||
          data.recorded !== true || data.operation !== 'grant_test_coins' || !isOwnerUuid(data.auditId) ||
          data.idempotencyKey !== key || data.actorId !== actorId || !recipients.includes(data.targetId) ||
          !Number.isSafeInteger(data.amount) || data.amount <= 0 ||
          (!lookup && (data.targetId !== target || data.amount !== Number(amount)))) {
        setMessage('No matching receipt confirmed. Check the pending grant before submitting again.')
        return
      }
      sessionStorage.removeItem(storageKey)
      setMessage('Issued '+data.amount+' test coins to '+data.targetId+'. Audit ID: '+data.auditId)
      setAmount('')
      setReason('')
    } catch {
      if (inflight.current === controller && isCurrent()) setMessage('Unable to confirm this grant. Check its receipt in this tab.')
    } finally {
      if (inflight.current === controller) {inflight.current=null;setBusy(false)}
    }
  }
  return <form className="fv-oc-form" onSubmit={event=>{event.preventDefault();void submit(false)}}>
    <h3>Issue noncash test coins</h3>
    <label>Recipient<select value={target} disabled={busy} onChange={e=>setTarget(e.target.value)}>
      {recipients.map(id=><option key={id} value={id}>{id === actorId ? 'Your CEO account' : 'Other authorized CEO account'} ({id})</option>)}
    </select></label>
    <label>Test coins<input type="number" min="1" max="1000000" step="1" required value={amount} disabled={busy}
      onChange={e=>setAmount(e.target.value)}/></label>
    <label>Reason<textarea required minLength={12} maxLength={600} value={reason} disabled={busy} onChange={e=>setReason(e.target.value)}/></label>
    <button type="submit" disabled={busy}>Issue test coins</button>
    <button type="button" disabled={busy} onClick={()=>submit(true)}>Check pending grant</button>
    {message && <p role="status">{message}</p>}
  </form>
}
