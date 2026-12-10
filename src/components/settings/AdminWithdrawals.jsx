import { useEffect, useRef, useState } from 'react'
import OwnerPayoutTest from './OwnerPayoutTest.jsx'
import { supabase } from '../../services/supabase.js'

const dollars = cents => Number.isSafeInteger(cents) ? (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' }) : 'Unavailable'

export default function AdminWithdrawals({ userId }) {
  const [status, setStatus] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const active = useRef(null)
  async function run(action) {
    if (active.current) return
    const controller = new AbortController()
    active.current = controller
    setBusy(true)
    setError('')
    try {
      const { data, error: authError } = await supabase.auth.getSession()
      if (authError || data.session?.user.id !== userId) throw Error('Sign in again to continue.')
      const result = await supabase.functions.invoke('stripe-us-payout', {
        body: action === 'onboard' ? { action, confirm: true } : { action }
      })
      if (controller.signal.aborted) return
      if (result.error || !result.data) throw Error('Bank setup is temporarily unavailable. Refresh status before trying again.')
      if (action === 'onboard') {
        const link = new URL(result.data.url)
        if (link.protocol !== 'https:' || !['connect.stripe.com', 'accounts.stripe.com'].includes(link.hostname) || link.username || link.password) throw Error('Bank setup link could not be verified.')
        window.location.assign(link.href)
      } else setStatus(result.data)
    } catch (err) {
      if (!controller.signal.aborted) { setStatus(null); setError(err.message || 'Unable to load withdrawals.') }
    } finally {
      if (active.current === controller) active.current = null
      if (!controller.signal.aborted) setBusy(false)
    }
  }
  useEffect(() => {
    void run('status')
    return () => { active.current?.abort(); active.current = null }
  }, [userId])
  return <div className="settings-section">
    <div className="settings-info-card">
      <b>Available creator earnings</b>
      <h2>{dollars(status?.withdrawable_cents)}</h2>
      <p>Minimum withdrawal: $25.00</p>
      <p>US bank account: {status?.bank_ready ? 'Verified' : status?.bank_connected ? 'Verification required' : status?.enabled ? 'Not connected' : 'Unavailable'}</p>
      {status?.enabled && !status.bank_ready && <button type="button" className="settings-row" disabled={busy || (status.onboarding_claimed && !status.bank_connected)} onClick={() => run('onboard')}><span><b>{status.bank_connected ? 'Continue bank verification' : 'Connect bank account'}</b><small>Secure setup through Stripe</small></span><i>›</i></button>}
      <button type="button" className="settings-row" disabled><span><b>Withdraw</b><small>Withdrawals are disabled during bank setup.</small></span></button>
      {status?.enabled === false && <p>Withdrawals are not available for this account yet.</p>}
      {error && <p role="alert">{error}</p>}
      <button type="button" className="account-back" disabled={busy} onClick={() => run('status')}>{busy ? 'Checking…' : 'Refresh status'}</button>
    </div>
    {status?.enabled&&status.bank_ready&&<OwnerPayoutTest key={userId} userId={userId}/>}
  </div>
}
