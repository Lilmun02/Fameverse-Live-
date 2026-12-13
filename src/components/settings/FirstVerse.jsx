import { useEffect, useState } from 'react'
import { FIRST_VERSE_MISSIONS, loadFirstVerseStatus } from '../../services/firstVerse.js'

function MissionCard({ mission, done }) {
  return (
    <div className={`fv-fv-mission ${done ? 'is-done' : ''}`} data-testid={`first-verse-${mission.key}`}>
      <i aria-hidden="true">{done ? '✓' : '🔒'}</i>
      <span><b>{mission.title}{!mission.required && <em>BONUS</em>}</b><small>{mission.detail}</small></span>
    </div>
  )
}

// Native parity: FirstVerseBetaScreen (Build 48).
export default function FirstVerse({ userId, isOwner, onBack, onReviewPolicy }) {
  const [status, setStatus] = useState(null)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    let active = true
    setError('')
    setStatus(null)
    loadFirstVerseStatus(userId).then((value) => { if (active) setStatus(value) })
      .catch(() => { if (active) setError('First Verse progress could not load. Tap to try again.') })
    return () => { active = false }
  }, [userId,retry])

  const unlocked = Boolean(status?.badgeUnlocked)
  return (
    <section className="fv-legal-screen fv-first-verse">
      <header className="fv-legal-bar"><button type="button" onClick={onBack} aria-label="Back to Settings">‹</button><h2>First Verse</h2><span /></header>
      {error && <button type="button" className="fv-coin-notice fv-fv-retry" onClick={() => setRetry((n) => n + 1)}>{error}</button>}
      {!status && !error && <p className="fv-coin-copy" role="status">Loading First Verse progress…</p>}
      {status && (
        <div className={`fv-fv-hero ${unlocked ? 'is-unlocked' : ''}`} data-testid="first-verse-progress-card">
          <div className="fv-fv-hero-top">
            <div className={`fv-fv-badge ${unlocked ? '' : 'is-locked'}`} aria-hidden="true"><span>⛨<small>ART PENDING</small></span>{!unlocked && <i>🔒</i>}</div>
            <div><strong>{unlocked ? 'First Verse earned' : 'Your badge is waiting'}</strong><small>{unlocked ? 'You unlocked the First Verse badge.' : 'Complete First Verse requirements and meet policy eligibility to unlock your badge.'}</small></div>
          </div>
          {status.enrolled ? <>
            <div className="fv-fv-progress-row"><b data-testid="first-verse-progress-text">{status.completedRequired}/{status.requiredTotal} requirements</b><em>{Math.round(status.progress * 100)}%</em></div>
            <div className="fv-fv-bar"><span style={{ width: `${Math.round(status.progress * 100)}%` }} /></div>
            {status.completedOptional > 0 && <small className="fv-fv-bonus">{status.completedOptional} bonus check{status.completedOptional === 1 ? '' : 's'} completed</small>}
          </> : (
            <div className="fv-fv-unavailable" role="status">
              <b>First Verse progress unavailable</b>
              <small>{isOwner
                ? 'Owner and admin accounts are excluded from First Verse progress by the server, so this account can view the requirements but cannot earn the badge.'
                : 'First Verse progress is available to enrolled accounts that have signed the current Fameverse policy.'}</small>
              {!isOwner && onReviewPolicy && <button type="button" className="fv-legal-secondary" onClick={onReviewPolicy}>Review Fameverse policy</button>}
            </div>
          )}
        </div>
      )}
      <span className="fv-legal-label">FIRST VERSE REQUIREMENTS</span>
      <div className="fv-fv-list">{FIRST_VERSE_MISSIONS.filter((m) => m.required).map((m) => <MissionCard key={m.key} mission={m} done={Boolean(status?.completed.has(m.key))} />)}</div>
      <span className="fv-legal-label">BONUS CHECKS</span>
      <div className="fv-fv-list">{FIRST_VERSE_MISSIONS.filter((m) => !m.required).map((m) => <MissionCard key={m.key} mission={m} done={Boolean(status?.completed.has(m.key))} />)}</div>
      <p className="fv-coin-notice">First Verse recognizes completion of the listed requirements. It does not grant financial rewards.</p>
    </section>
  )
}
