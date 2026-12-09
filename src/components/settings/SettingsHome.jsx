import { useEffect, useState } from 'react'
import AdminWithdrawals from './AdminWithdrawals.jsx'
import './settings-pilot.css'
import { loadBetaWalletBalance } from '../../services/giftWallet.js'
import { loadFirstVerseStatus } from '../../services/firstVerse.js'

function Row({ title, detail, onClick, danger = false }) {
  return <button type="button" className={`settings-row ${danger ? 'is-danger' : ''}`} onClick={onClick}><span><b>{title}</b><small>{detail}</small></span><i>›</i></button>
}

// Section order follows native native_profile_settings_part.dart (Build 48).
export default function SettingsHome({ session, isOwner = false, openProfileMode, setSettingsDetail, signOut }) {
  const userId = session.user.id
  const [showWithdrawals, setShowWithdrawals] = useState(false)
  const [balance, setBalance] = useState(null)
  const [firstVerse, setFirstVerse] = useState(null)

  useEffect(() => {
    let active = true
    loadBetaWalletBalance(userId).then((v) => { if (active) setBalance(v) }).catch(() => { if (active) setBalance(-1) })
    loadFirstVerseStatus().then((v) => { if (active) setFirstVerse(v) }).catch(() => { if (active) setFirstVerse(null) })
    return () => { active = false }
  }, [userId])

  const walletDetail = balance === null ? 'Loading coin balance…' : balance < 0 ? 'Balance, purchases and gifting' : `${balance.toLocaleString()} coins · Balance, purchases and gifting`
  const fvLabel = !firstVerse ? 'Requirements and badge progress'
    : !firstVerse.enrolled ? (isOwner ? 'Owner accounts are excluded · view requirements' : 'Not enrolled')
      : firstVerse.badgeUnlocked ? 'First Verse unlocked'
        : `${firstVerse.completedRequired} of ${firstVerse.requiredTotal} required missions complete`

  return (
    <section className="panel full-panel account-panel settings-home fv-settings-safe-screen">
      <header className="fv-settings-fixed-heading">
        <button className="account-back" onClick={() => showWithdrawals ? setShowWithdrawals(false) : openProfileMode('view')}>← {showWithdrawals ? 'Settings' : 'Profile'}</button>
        <h2>{showWithdrawals ? 'Withdrawals' : 'Settings'}</h2>
      </header>
      <div className="fv-settings-scroll" key={showWithdrawals ? 'withdrawals' : 'settings'}>
      {showWithdrawals && isOwner ? <AdminWithdrawals key={userId} userId={userId}/> : <>

      <div className="settings-section">
        <strong className="settings-section-title">Account</strong>
        <Row title="Edit profile" detail="Name, photo, username and bio" onClick={() => openProfileMode('edit')} />
        <Row title="Account & security" detail={`${session.user.email} · password reset`} onClick={() => setSettingsDetail('account')} />
        <Row title="Privacy" detail="Who can see your profile and lists" onClick={() => setSettingsDetail('privacyControls')} />
        <Row title="Gift badges" detail="Your gifter level, badge collection and next unlock" onClick={() => setSettingsDetail('giftBadges')} />
      </div>

      <div className="settings-section">
        <strong className="settings-section-title">Creator & wallet</strong>
        <button type="button" className="settings-row fv-wallet-row" data-testid="settings-coin-store" onClick={() => setSettingsDetail('coinStore')}><span><b>Fame Coins</b><small>{walletDetail}</small></span><i>›</i></button>
        {isOwner && <Row title="Withdrawals" detail="Secure bank setup and eligible earnings" onClick={() => setShowWithdrawals(true)} />}
        <Row title={isOwner ? 'My Creator Account' : 'Creator Studio'} detail="Live setup, history and gift activity" onClick={() => openProfileMode('studio')} />
      </div>

      <div className="settings-section">
        <strong className="settings-section-title">Preferences</strong>
        <Row title="Notifications" detail="Inbox delivery and optional browser alerts" onClick={() => setSettingsDetail('notifications')} />
        <Row title="Live preferences" detail="Title and goal for your next Live" onClick={() => setSettingsDetail('livePreferences')} />
      </div>

      <div className="settings-section">
        <strong className="settings-section-title">First Verse</strong>
        <button type="button" className="settings-row fv-first-verse-row" data-testid="settings-first-verse" onClick={() => setSettingsDetail('firstVerse')}>
          <span><b>First Verse</b><small>{fvLabel}</small>
            {firstVerse?.enrolled && <span className="fv-fv-bar" aria-label={`${Math.round(firstVerse.progress * 100)}% complete`}><span style={{ width: `${Math.round(firstVerse.progress * 100)}%` }} /></span>}
          </span><i>›</i>
        </button>
      </div>

      <div className="settings-section">
        <strong className="settings-section-title">Safety & account</strong>
        <Row title="Safety & legal" detail="Terms, privacy, community and creator rules" onClick={() => setSettingsDetail('policyReview')} />
        <Row title="Report a problem" detail="Send a private beta report to Fameverse" onClick={() => window.dispatchEvent(new Event('fameverse:open-feedback'))} />
        <Row title="Sign out" detail="Sign out of this Fameverse account" danger onClick={signOut} />
      </div>
      </>}
      </div>
    </section>
  )
}
