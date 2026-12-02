import { useEffect, useRef, useState } from 'react'
import '../../styles/web/platform-owner.css'
import OwnerConsoleWorkspace from './OwnerConsoleWorkspace.jsx'

export default function WebOwnerCommandCenter({ account, authGeneration }) {
  const userId = account.session?.user?.id || null
  const token = account.session?.access_token || null
  const owner = Boolean(userId && account.profile?.account_role === 'owner')
  const sessionKey = userId && token ? `${userId}:${token}` : null
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState({ key: null, state: 'checking', summary: null, message: '' })
  // Every mount starts closed, including an upgrade from a version with no
  // persistent lock. No owner data or credentials are stored by this gate.
  const lockRequired = useRef(true)
  const ownerIdentity = useRef(null)
  const unlockPermit = useRef(null)
  const pendingCheck = useRef(null)

  // Unlocking always verifies the existing account and network on the server.
  // No new code, separate login, or Vercel setup form is required.
  useEffect(() => {
    if (!owner || !token || !sessionKey) {
      lockRequired.current = true
      ownerIdentity.current = null
      unlockPermit.current = null
      pendingCheck.current = null
      setResult(prev => prev.state === 'locked' && prev.summary === null ? prev :
        { ...prev, state: 'locked', summary: null, message: '' })
      return undefined
    }
    if (ownerIdentity.current !== userId) {
      lockRequired.current = true
      ownerIdentity.current = userId
      unlockPermit.current = null
      pendingCheck.current = null
    }
    const controller = new AbortController()
    const generation = authGeneration.current
    let active = true
    let start, deadline
    const whenHidden = () => {
      if (!active || document.visibilityState === 'visible') return false
      lockRequired.current = true
      unlockPermit.current = null
      pendingCheck.current = null
      window.clearTimeout(start)
      window.clearTimeout(deadline)
      controller.abort()
      setResult({ key: sessionKey, state: 'locked', summary: null, message: '' })
      return true
    }
    const outdated = () => {
      if (!active || controller.signal.aborted) return true
      if (authGeneration.current !== generation) {
        lockRequired.current = true
        unlockPermit.current = null
        pendingCheck.current = null
        controller.abort()
        setResult({ key: sessionKey, state: 'locked', summary: null, message: '' })
        return true
      }
      return whenHidden()
    }
    document.addEventListener('visibilitychange', whenHidden)
    // Preserve only the same pending request across StrictMode's setup/cleanup.
    const samePending = pendingCheck.current?.key === sessionKey && pendingCheck.current?.attempt === attempt
    if (lockRequired.current && unlockPermit.current !== sessionKey && !samePending) {
      pendingCheck.current = null
      setResult({ key: sessionKey, state: 'locked', summary: null, message: '' })
    } else if (!whenHidden()) {
      lockRequired.current = true
      pendingCheck.current = { key: sessionKey, attempt }
      unlockPermit.current = null
      setResult({ key: sessionKey, state: 'checking', summary: null, message: '' })

      start = window.setTimeout(() => {
        if (outdated()) return
        deadline = window.setTimeout(() => {
          if (outdated()) return
          controller.abort()
          lockRequired.current = true
          pendingCheck.current = null
          setResult({key:sessionKey,state:'unavailable',summary:null,message:'The secure owner check timed out. Retry to verify access again.'})
        }, 10000)
        fetch('/api/owner/control', {
          method: 'POST',
          credentials: 'same-origin',
          cache: 'no-store',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ action: 'access' }),
        }).then(async (response) => {
          if (outdated()) return
          const type = String(response.headers.get('content-type') || '')
          if (!type.includes('application/json')) throw new Error('The protected preview session could not be verified.')
          const data = await response.json()
          if (outdated()) return
          pendingCheck.current = null
          if (response.status === 403 && data?.code === 'NETWORK_DENIED') {
            lockRequired.current = true
            setResult({ key: sessionKey, state: 'network', summary: null, message: '' })
          } else if (!response.ok || !data?.authorized || data?.mode !== 'owner-access') {
            lockRequired.current = true
            setResult({ key: sessionKey, state: 'denied', summary: null, message: data?.error || 'Owner access was denied.' })
          } else {
            lockRequired.current = false
            setResult({ key: sessionKey, state: 'ready', summary: null, message: '' })
          }
        }).catch(() => {
          if (!outdated()) {
            lockRequired.current = true
            pendingCheck.current = null
            setResult({ key: sessionKey, state: 'unavailable', summary: null, message: 'The secure owner check could not be completed.' })
          }
        }).finally(() => window.clearTimeout(deadline))
      }, 80)
    }

    return () => {
      active = false
      document.removeEventListener('visibilitychange', whenHidden)
      window.clearTimeout(start)
      window.clearTimeout(deadline)
      controller.abort()
    }
  }, [owner, token, sessionKey, userId, attempt, authGeneration])

  // Prevent sensitive figures remaining on screen unattended. A retry requires
  // fresh authentication and IP checks on the server.
  useEffect(() => {
    if (result.state !== 'ready') return undefined
    const expiry = window.setTimeout(() => {
      lockRequired.current = true
      unlockPermit.current = null
      pendingCheck.current = null
      setResult(prev => ({ ...prev, state: 'locked', summary: null }))
    }, 5 * 60 * 1000)
    return () => window.clearTimeout(expiry)
  }, [result.state])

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

  const current = result.key === sessionKey ? result : { state: 'checking', summary: null, message: '' }
  return <section className="fv-owner-page fv-owner-full" aria-labelledby="fv-owner-title">
    {current.state !== 'ready' && <header className="fv-owner-heading">
      <div><span className="fv-web-eyebrow">FAMEVERSE · WEB ONLY</span>
        <h1 id="fv-owner-title">Owner Command Center</h1>
        <p>Protected by your Fameverse account and one approved network IP. No additional sign-in code.</p>
      </div>
      <span className="fv-owner-readonly">OWNER ONLY</span>
    </header>}
    {current.state === 'ready' ?
      <OwnerConsoleWorkspace token={token} overview={current.summary}
        onLock={() => { lockRequired.current = true; unlockPermit.current = null; pendingCheck.current = null; setResult(prev => ({...prev,state:'locked',summary:null})) }} />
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
        if (document.visibilityState !== 'visible') return
        unlockPermit.current = sessionKey
        setAttempt(n => n + 1)
      }}>{current.state === 'locked' ? 'Unlock secure access' : 'Retry secure access'}</button>}
    </div>}
  </section>
}
