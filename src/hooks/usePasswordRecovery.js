import { useEffect, useState } from 'react'
import { recoveryLinkPresented, supabase } from '../services/supabase.js'

const COOLDOWN_MS = 60_000
const isRateLimit = (error) => error?.status === 429 || ['over_email_send_rate_limit', 'over_request_rate_limit'].includes(error?.code)

// Password reset for the PWA. Only a Supabase recovery session for the same
// account may change the password; a URL flag alone never does.
export function usePasswordRecovery() {
  const [active, setActive] = useState(recoveryLinkPresented)
  const [recoveryUserId, setRecoveryUserId] = useState(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [cooldownUntil, setCooldownUntil] = useState(0)

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      const userId = session?.user?.id || null
      if (event === 'PASSWORD_RECOVERY' || (recoveryLinkPresented && userId && ['SIGNED_IN', 'INITIAL_SESSION'].includes(event))) {
        setRecoveryUserId(userId)
        setActive(true)
      }
      if (event === 'SIGNED_OUT') setRecoveryUserId(null)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const requestReset = async (rawEmail) => {
    if (busy) return
    const email = String(rawEmail || '').trim()
    if (!email) return setMessage('Enter your email address first.')
    const wait = Math.ceil((cooldownUntil - Date.now()) / 1000)
    if (wait > 0) return setMessage(`Please wait ${wait} seconds before requesting another reset email.`)
    setBusy(true)
    setMessage('')
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + '/' })
      if (error) {
        if (!isRateLimit(error)) return setMessage('Unable to send a reset email right now. Please try again later.')
        const seconds = Number(error.message?.match(/after (\d+) seconds?/i)?.[1]) || 60
        setCooldownUntil(Date.now() + seconds * 1000)
        return setMessage(`Too many reset requests. Please wait ${seconds} seconds before trying again.`)
      }
      setCooldownUntil(Date.now() + COOLDOWN_MS)
      setMessage('If that account exists, check your email (including spam) for a reset link.')
    } catch {
      setMessage('Network error while requesting a reset. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  const completeReset = async (session, password, confirm) => {
    if (busy) return false
    if (password.length < 6) return setMessage('Use at least 6 characters.'), false
    if (password !== confirm) return setMessage('Passwords do not match.'), false
    if (!recoveryUserId || session?.user?.id !== recoveryUserId) {
      setMessage('This reset link expired or belongs to another account. Request a new reset email.')
      return false
    }
    setBusy(true)
    try {
      const { error } = await supabase.auth.updateUser({ password })
      if (error) return setMessage('Unable to update your password. Request a fresh reset link.'), false
      setRecoveryUserId(null)
      setActive(false)
      setMessage('')
      window.history.replaceState(window.history.state, '', window.location.pathname)
      return true
    } finally {
      setBusy(false)
    }
  }

  const cancel = () => {
    setActive(false)
    setMessage('')
    window.history.replaceState(window.history.state, '', window.location.pathname)
  }

  return { active, busy, message, setMessage, requestReset, completeReset, cancel, authorized: Boolean(recoveryUserId) }
}
