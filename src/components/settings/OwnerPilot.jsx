import { useEffect, useRef, useState } from 'react'
import { supabase } from '../../services/supabase.js'
import { ownerPilot } from '../../services/economy/ownerPilot.mjs'

const messages = {
  ready: 'Send $1.00 USD from Fameverse funds to your connected Stripe account for automatic bank payout.',
  pending: 'Transfer recorded. Bank payout pending.',
  paid: 'Stripe reports the bank payout paid.',
  bank: 'Check your bank setup and automatic payout schedule.',
  funds: 'Waiting for $1.00 in available Stripe funds.',
  review: 'Payment status needs review. Check Stripe before taking further action.',
  error: 'Unable to verify payout status. Check status before trying again.'
}

export default function OwnerPilot({ userId }) {
  const [phase, setPhase] = useState('hidden')
  const [busy, setBusy] = useState(false)
  const locked = useRef(false)
  useEffect(() => {
    let active = true
    ownerPilot(supabase, userId).then(value => {
      if (active) setPhase(value)
    }).catch(() => { if (active) setPhase('error') })
    return () => { active = false }
  }, [userId])

  async function run() {
    if (locked.current) return
    const send = phase === 'ready'
    if (send && !window.confirm('Send a real, one-time $1.00 USD test from Fameverse to your connected Stripe account for automatic bank payout?')) return
    locked.current = true
    setBusy(true)
    try {
      const action = send ? 'withdraw' : phase === 'pending' ? 'reconcile' : 'status'
      setPhase(await ownerPilot(supabase, userId, action))
    } catch {
      setPhase('error')
    } finally {
      locked.current = false
      setBusy(false)
    }
  }

  if (phase === 'hidden') return null
  return <section className="fv-wallet-balance" aria-label="Owner payout test">
    <strong>Owner payout test</strong>
    <p role="status">{busy ? 'Contacting Stripe…' : messages[phase]}</p>
    {phase !== 'paid' && <button type="button" className="fv-settings-primary" disabled={busy} onClick={run}>
      {phase === 'ready' ? 'Test $1 payout' : 'Check payout status'}
    </button>}
  </section>
}
