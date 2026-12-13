import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import '../../styles/web/platform-owner.css'
import OwnerConsoleWorkspace from './OwnerConsoleWorkspace.jsx'

const LOCK_INTERVAL = 5 * 60 * 1000
const remainingLockTime = deadline => Math.min(deadline.wall - Date.now(), deadline.monotonic - performance.now())

export default function WebOwnerCommandCenter({ account, authGeneration }) {
  const userId = account.session?.user?.id || null
  const token = account.session?.access_token || null
  const owner = Boolean(userId && account.profile?.account_role === 'owner')
  const sessionKey = userId && token ? `${userId}:${token}` : null
  const renderedGeneration = authGeneration.current
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState({ key: null, state: 'checking', summary: null, message: '' })
  // Every mount starts closed, including an upgrade from a version with no
  // persistent lock. No owner data or credentials are stored by this gate.
  const lockRequired = useRef(true)
  const ownerIdentity = useRef(null)
  const unlockPermit = useRef(null)
  const pendingCheck = useRef(null)
  const unattendedDeadline = useRef(null)
  const activeCheck = useRef(null)
  const lock = useCallback(() => {
    lockRequired.current = true
    unlockPermit.current = null
    pendingCheck.current = null
    unattendedDeadline.current = null
    activeCheck.current?.abort()
    setResult(prev => ({ ...prev, state: 'locked', summary: null, message: '' }))
  }, [])
  const lockLease = useCallback(lease => {
    // An old render, timer or workspace must never lock a newer unlock.
    if (lease && lease === unattendedDeadline.current) lock()
  }, [lock])
  const sessionMatches = useCallback(key => authGeneration.expectedSessionKey === undefined ||
    Boolean(key && key === authGeneration.expectedSessionKey), [authGeneration])
  const leaseStatus = useCallback(lease => {
    if (!lease || lease !== unattendedDeadline.current) return 'replaced'
    if (document.visibilityState !== 'visible') return 'hidden'
    if (remainingLockTime(lease) <= 0) return 'expired'
    if (authGeneration.current !== lease.generation || !sessionMatches(lease.sessionKey)) return 'auth-changed'
    return 'current'
  }, [authGeneration, sessionMatches])
  const ensureCurrent = useCallback(lease => {
    const status = leaseStatus(lease)
    if (status === 'current') return true
    // A refresh immediately bars the old workspace, but retains the deadline
    // for a fresh server check with the updated session. Expiry does not.
    if (status === 'expired' || status === 'hidden') lockLease(lease)
    return false
  }, [leaseStatus, lockLease])

  const lease = unattendedDeadline.current
  const observedStatus = leaseStatus(lease)
  const sessionAligned = sessionMatches(sessionKey)
  // Keep the committed account available to the auth listener, even before
  // Supabase's first INITIAL_SESSION notification reaches this subscriber.
  useLayoutEffect(() => { authGeneration.committedSessionKey = sessionKey }, [authGeneration, sessionKey])
  // This guard spans the entire gate lifetime, not just an aligned access
  // effect. A hidden transition must survive event/account mismatch periods.
  useLayoutEffect(() => {
    let active = true
    const whenHidden = () => {
      if (active && document.visibilityState !== 'visible') lock()
    }
    document.addEventListener('visibilitychange', whenHidden)
    whenHidden()
    return () => { active = false; document.removeEventListener('visibilitychange', whenHidden) }
  }, [lock])
  // Latch invalidity seen by this committed render, even if the clock or
  // visibility changes again. Discarded speculative renders have no effect.
  // Also recheck at commit: React may briefly insert DOM before layout effects.
  useLayoutEffect(() => {
    if (observedStatus === 'expired' || observedStatus === 'hidden') lockLease(lease)
    else if (lease) ensureCurrent(lease)
  })

  // Unlocking always verifies the existing account and network on the server.
  // No new code, separate login, or Vercel setup form is required.
  useEffect(() => {
    if (!owner || !token || !sessionKey) {
      lockRequired.current = true
      ownerIdentity.current = null
      unlockPermit.current = null
      pendingCheck.current = null
      unattendedDeadline.current = null
      setResult(prev => prev.state === 'locked' && prev.summary === null ? prev :
        { ...prev, state: 'locked', summary: null, message: '' })
      return undefined
    }
    // An auth event's session may arrive before React's account update. Never
    // revalidate or unlock the old token while waiting for that update.
    if (authGeneration.current !== renderedGeneration) return undefined
    if (!sessionMatches(sessionKey)) {
      if (!unattendedDeadline.current) setResult({ key: sessionKey, state: 'locked', summary: null, message: '' })
      return undefined
    }
    if (ownerIdentity.current !== userId) {
      lockRequired.current = true
      ownerIdentity.current = userId
      unlockPermit.current = null
      pendingCheck.current = null
      unattendedDeadline.current = null
    }
    const controller = new AbortController()
    activeCheck.current = controller
    const generation = renderedGeneration
    let active = true
    let start, deadline
    const whenHidden = () => {
      if (!active || document.visibilityState === 'visible') return false
      lockRequired.current = true
      unlockPermit.current = null
      pendingCheck.current = null
      unattendedDeadline.current = null
      window.clearTimeout(start)
      window.clearTimeout(deadline)
      controller.abort()
      setResult({ key: sessionKey, state: 'locked', summary: null, message: '' })
      return true
    }
    const outdated = () => {
      if (!active || controller.signal.aborted) return true
      if (authGeneration.current !== generation || !sessionMatches(sessionKey) ||
        (unattendedDeadline.current && remainingLockTime(unattendedDeadline.current) <= 0)) {
        lockRequired.current = true
        unlockPermit.current = null
        pendingCheck.current = null
        unattendedDeadline.current = null
        controller.abort()
        setResult({ key: sessionKey, state: 'locked', summary: null, message: '' })
        return true
      }
      return whenHidden()
    }
    // Preserve only the same pending request across StrictMode's setup/cleanup.
    const samePending = pendingCheck.current?.key === sessionKey && pendingCheck.current?.attempt === attempt &&
      pendingCheck.current?.generation === generation
    const permitted = unlockPermit.current?.key === sessionKey && unlockPermit.current?.generation === generation
    if (lockRequired.current && !permitted && !samePending) {
      pendingCheck.current = null
      unattendedDeadline.current = null
      setResult({ key: sessionKey, state: 'locked', summary: null, message: '' })
    } else if (!whenHidden()) {
      lockRequired.current = true
      pendingCheck.current = { key: sessionKey, attempt, generation }
      unlockPermit.current = null
      setResult({ key: sessionKey, state: 'checking', summary: null, message: '' })

      start = window.setTimeout(() => {
        if (outdated()) return
        deadline = window.setTimeout(() => {
          if (outdated()) return
          controller.abort()
          lockRequired.current = true
          pendingCheck.current = null
          unattendedDeadline.current = null
          setResult({key:sessionKey,state:'unavailable',summary:null,message:'The secure owner check timed out. Retry to verify access again.'})
        }, 10000)
        const request = {
          method: 'POST',
          credentials: 'same-origin',
          cache: 'no-store',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ action: 'access' }),
        }
        if (outdated()) return
        fetch('/api/owner/control', request).then(async (response) => {
          if (outdated()) return
          const type = String(response.headers.get('content-type') || '')
          if (!type.includes('application/json')) throw new Error('The protected preview session could not be verified.')
          const data = await response.json()
          if (outdated()) return
          pendingCheck.current = null
          if (response.status === 403 && data?.code === 'NETWORK_DENIED') {
            lockRequired.current = true
            unattendedDeadline.current = null
            setResult({ key: sessionKey, state: 'network', summary: null, message: '' })
          } else if (!response.ok || !data?.authorized || data?.mode !== 'owner-access') {
            lockRequired.current = true
            unattendedDeadline.current = null
            setResult({ key: sessionKey, state: 'denied', summary: null, message: data?.error || 'Owner access was denied.' })
          } else {
            const original = unattendedDeadline.current || {
              wall: Date.now() + LOCK_INTERVAL, monotonic: performance.now() + LOCK_INTERVAL,
            }
            // The clocks survive refresh, but a workspace lease never gains a
            // new auth generation: stale callbacks must remain stale forever.
            unattendedDeadline.current = { ...original, generation, sessionKey }
            lockRequired.current = false
            setResult({ key: sessionKey, state: 'ready', summary: null, message: '' })
          }
        }).catch(() => {
          if (!outdated()) {
            lockRequired.current = true
            pendingCheck.current = null
            unattendedDeadline.current = null
            setResult({ key: sessionKey, state: 'unavailable', summary: null, message: 'The secure owner check could not be completed.' })
          }
        }).finally(() => window.clearTimeout(deadline))
      }, 80)
    }

    return () => {
      active = false
      window.clearTimeout(start)
      window.clearTimeout(deadline)
      controller.abort()
      if (activeCheck.current === controller) activeCheck.current = null
    }
  }, [owner, token, sessionKey, userId, attempt, authGeneration, renderedGeneration, sessionAligned, sessionMatches])

  // The original deadline also runs during a token refresh access check. A
  // delayed or early timer must not turn the interval into a new five minutes.
  useEffect(() => {
    const lease = unattendedDeadline.current
    if (!lease || (result.state !== 'ready' && result.state !== 'checking')) return undefined
    let expiry
    const arm = () => {
      if (lease !== unattendedDeadline.current) return
      const remaining = remainingLockTime(lease)
      // This observation is conclusive: never reread a rolled-back wall clock
      // and accidentally drop the only expiry timer.
      if (remaining <= 0) { lockLease(lease); return }
      expiry = window.setTimeout(arm, Math.max(1, Math.ceil(remaining)))
    }
    const onFocus = () => ensureCurrent(lease)
    arm()
    window.addEventListener('focus', onFocus)
    return () => { window.clearTimeout(expiry); window.removeEventListener('focus', onFocus) }
  }, [result.state, lease, ensureCurrent, lockLease])

  if (!userId) return <section className="fv-owner-denied">
    <h1>Sign in to Fameverse</h1>
    <p>Use your existing Fameverse account in the sign-in menu above. No extra code or separate account is required.</p>
  </section>
  if (!account.profile) return <section className="fv-owner-denied" role="status">
    <h1>Checking your Fameverse account…</h1>
    <p>Verifying your account permissions.</p>
  </section>
  if (!owner) return <section className="fv-owner-denied" role="alert">
    <h1>Owner account required</h1>
    <p>This account doesn't have verified Fameverse owner permissions.</p>
    <a href="/">Return to Home</a>
  </section>
  if (!token) return <section className="fv-owner-denied" role="status">
    <h1>Session unavailable</h1>
    <p>Your Fameverse session could not be verified. Sign in again to continue.</p>
  </section>

  const matched = result.key === sessionKey ? result : { state: 'checking', summary: null, message: '' }
  const current = matched.state === 'ready' && observedStatus !== 'current' ?
    { state: observedStatus === 'auth-changed' ? 'checking' : 'locked', summary: null, message: '' } : matched
  return <section className="fv-owner-page fv-owner-full" aria-labelledby="fv-owner-title">
    {current.state !== 'ready' && <header className="fv-owner-heading">
      <div><span className="fv-web-eyebrow">FAMEVERSE · WEB ONLY</span>
        <h1 id="fv-owner-title">Owner Command Center</h1>
        <p>Protected by your Fameverse account and one approved network IP. No additional sign-in code.</p>
      </div>
      <span className="fv-owner-readonly">OWNER ONLY</span>
    </header>}
    {current.state === 'ready' ?
      <OwnerConsoleWorkspace actorId={userId} token={token} overview={current.summary} onLock={() => lockLease(lease)}
        lease={lease} ensureCurrent={ensureCurrent} lockLease={lockLease} leaseStatus={leaseStatus} />
     : <div className="fv-owner-lock" role="status">
      <h2>{current.state === 'checking' ? 'Checking account and IP…' :
        current.state === 'network' ? 'Network blocked' :
        current.state === 'locked' ? 'Owner dashboard locked' :
        current.state === 'denied' ? 'Access denied' : 'Access unavailable'}</h2>
      <p>{current.state === 'checking' ? 'Verifying your existing Fameverse session and approved network.' :
        current.state === 'network' ? 'This IP address is not approved for the Owner Command Center. No owner data was loaded.' :
        current.state === 'locked' ? current.message || 'Your private overview is locked. Unlock it with fresh account and network checks.' :
        current.message || 'Your owner information remains protected.'}</p>
      {current.state !== 'checking' && <button type="button" onClick={() => {
        if (document.visibilityState !== 'visible' || authGeneration.current !== renderedGeneration || !sessionMatches(sessionKey)) return
        unattendedDeadline.current = null
        unlockPermit.current = { key: sessionKey, generation: renderedGeneration }
        setAttempt(n => n + 1)
      }}>{current.state === 'locked' ? 'Unlock secure access' : 'Retry secure access'}</button>}
      {current.state !== 'checking' && current.state !== 'network' && <p>
        If your password verification has expired, <a href="/?continue=admin">re-enter your Fameverse password</a> to start a fresh secure session.
      </p>}
      {current.state !== 'checking' && <p><a href="/">Return to Fameverse</a></p>}
    </div>}
  </section>
}
