import { useEffect, useRef, useState } from 'react'
import { supabase } from '../../services/supabase.js'
import { loadWithdrawalRecords } from '../../services/economy/withdrawalRecords.js'
import WithdrawalRequestForm from './WithdrawalRequestForm.jsx'

const dollars = cents => Number.isSafeInteger(cents) ? (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' }) : 'Unavailable'
const labels={pending_review:'Under review',approved:'Approved',processing:'Processing',held:'On hold',paid:'Paid',rejected:'Declined',failed:'Failed',cancelled:'Canceled',canceled:'Canceled'}
export default function AdminWithdrawals({ userId }) {
  const [records,setRecords]=useState(null)
  const [loading,setLoading]=useState(true)
  const [refresh,setRefresh]=useState(0)
  const [status, setStatus] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const active = useRef(null)
  useEffect(()=>{
    let mounted=true
    setLoading(true);setRecords(null)
    loadWithdrawalRecords(userId).then(value=>{if(mounted)setRecords(value)}).catch(()=>{}).finally(()=>{if(mounted)setLoading(false)})
    return ()=>{mounted=false}
  },[userId,refresh])
  async function run(action) {
    if (active.current) return
    const controller = new AbortController()
    active.current = controller
    setBusy(true)
    setError('')
    try {
      const { data, error: authError } = await supabase.auth.getUser()
      if (authError || data?.user?.id !== userId) throw Error('Sign in again to continue.')
      const result = await supabase.functions.invoke('stripe-us-payout', {
        body: action === 'onboard' ? { action, confirm: true } : { action }
      })
      if (controller.signal.aborted) return
      if (result.error || !result.data) throw Error('Bank connection is temporarily unavailable.')
      if (action === 'onboard') {
        const link = new URL(result.data.url)
        if (link.protocol !== 'https:' || !['connect.stripe.com', 'accounts.stripe.com'].includes(link.hostname) || link.username || link.password) throw Error('Bank setup link could not be verified.')
        window.location.assign(link.href)
      } else setStatus(result.data)
    } catch (err) {
      if (!controller.signal.aborted) { setStatus(null); setError(err.message || 'Bank connection is unavailable.') }
    } finally {
      if (active.current === controller) active.current = null
      if (!controller.signal.aborted) setBusy(false)
    }
  }
  useEffect(() => {
    void run('status')
    return () => { active.current?.abort(); active.current = null }
  }, [userId])
  const summary=records?.summary
  return <div className="settings-section">
    <div className="settings-info-card">
      <b>Available earnings</b>
      <h2 data-testid="withdrawal-available">{loading?'Loading…':dollars(summary?.available)}</h2>
      <div className="settings-list">
        <div><span>Pending earnings</span><strong>{dollars(summary?.pending)}</strong></div>
        <div><span>Reserved for withdrawals</span><strong>{dollars(summary?.reserved)}</strong></div>
        <div><span>Total paid</span><strong>{dollars(summary?.paid)}</strong></div>
      </div>
      <p>Minimum withdrawal: {dollars(summary?.minimum)}</p>
      <p>Standard delivery: estimated 1–3 business days after processing. Bank verification or holds may take longer.</p>
      {!loading&&!summary&&<p role="alert">Earnings could not load.</p>}
      <button type="button" className="account-back" onClick={()=>setRefresh(n=>n+1)}>Refresh earnings</button>
    </div>
    <div className="settings-info-card">
      <b>Bank account</b>
      <p>{status?.bank_ready ? 'Verified' : status?.bank_connected ? 'Verification required' : status?.enabled ? 'Not connected' : busy?'Checking…':'Unavailable'}</p>
      {status?.enabled && !status.bank_ready && <button type="button" className="settings-row" disabled={busy || (status.onboarding_claimed && !status.bank_connected)} onClick={() => run('onboard')}><span><b>{status.bank_connected ? 'Continue bank verification' : 'Connect bank account'}</b><small>Secure setup through Stripe</small></span><i>›</i></button>}
      <WithdrawalRequestForm userId={userId} summary={summary} gate={records?.gate} onRefresh={()=>setRefresh(n=>n+1)}/>
      {error && <p role="alert">{error}</p>}
      <button type="button" className="account-back" disabled={busy} onClick={() => run('status')}>{busy ? 'Checking…' : 'Refresh bank status'}</button>
    </div>
    <div className="settings-info-card">
      <b>Withdrawal history</b>
      {loading?<p>Loading history…</p>:!records?.history?<p>History unavailable.</p>:!records.history.length?<p>No withdrawals yet.</p>:records.history.map(row=><div className="settings-list" key={row.id}><div><strong>{dollars(row.amount)}</strong><span>{labels[row.status]||'Status unavailable'}</span></div><small>{row.date?new Date(row.date).toLocaleDateString():''}</small></div>)}
    </div>
  </div>
}
