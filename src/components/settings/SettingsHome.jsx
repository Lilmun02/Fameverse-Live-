import { useEffect, useLayoutEffect, useState } from 'react'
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
  useLayoutEffect(() => {
    const page = document.querySelector('.fv-native-page-scroll')
    if (page) page.scrollTop = 0
  }, [showWithdrawals])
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
    <section className="panel full-panel account-panel settings-home">
      <header>
        <button className="account-back" onClick={() => showWithdrawals ? setShowWithdrawals(false) : openProfileMode('view')}>← {showWithdrawals ? 'Settings' : 'Profile'}</button>
        <h2>{showWithdrawals ? 'Withdrawals' : 'Settings'}</h2>
      </header>
      {showWithdrawals && isOwner ? <AdminWithdrawals key={userId} userId={userId}/> : <>

      <div className="settings-section">
        <strong className="settings-section-title">Account &amp; security</strong>
        <Row title="Edit profile" detail="Name, photo, username and bio" onClick={() => openProfileMode('edit')} />
        <Row title="Account & security" detail={`${session.user.email} · account details`} onClick={() => setSettingsDetail('account')} />
        <Row title="Password reset" detail="Send a secure reset link to your account email" onClick={() => setSettingsDetail('passwordReset')} />
        <Row title="Account verification" detail="Review your account identity and email confirmation" onClick={() => setSettingsDetail('accountVerification')} />
      </div>

      <div className="settings-section">
        <strong className="settings-section-title">Creator Wallet</strong>
        <button type="button" className="settings-row fv-wallet-row" data-testid="settings-coin-store" onClick={() => setSettingsDetail('coinStore')}><span><b>Fame Coins</b><small>{walletDetail}</small></span><i>›</i></button>
        {isOwner && <Row title="Withdrawals" detail="Secure bank setup and eligible earnings" onClick={() => setShowWithdrawals(true)} />}
        <Row title="Gift earnings" detail="Your creator earnings activity" onClick={() => setSettingsDetail('giftEarnings')} />
        <Row title="Gift purchase history" detail="Your coin purchase orders and payment status" onClick={() => setSettingsDetail('giftPurchases')} />
        <Row title="Gift transaction history" detail="Gifts received and gifted to others" onClick={() => setSettingsDetail('giftTransactions')} />
      </div>

      <div className="settings-section">
        <strong className="settings-section-title">Privacy &amp; security</strong>
        <Row title="Privacy" detail="Current account visibility" onClick={() => setSettingsDetail('privacyControls')} />
        <Row title="Notifications" detail="Inbox delivery and optional browser alerts" onClick={() => setSettingsDetail('notifications')} />
      </div>

      <div className="settings-section">
        <strong className="settings-section-title">Creator Studio</strong>
        <button type="button" className="settings-row fv-first-verse-row" data-testid="settings-first-verse" onClick={() => setSettingsDetail('firstVerse')}>
          <span><b>First Verse</b><small>{fvLabel}</small>
            {firstVerse?.enrolled && <span className="fv-fv-bar" aria-label={`${Math.round(firstVerse.progress * 100)}% complete`}><span style={{ width: `${Math.round(firstVerse.progress * 100)}%` }} /></span>}
          </span><i>›</i>
        </button>
      </div>

      <div className="settings-section">
        <strong className="settings-section-title">Badges</strong>
        <Row title="Gifter level" detail="Gift progression, level requirements and earned badges" onClick={() => setSettingsDetail('giftBadges')} />
      </div>

      <div className="settings-section">
        <strong className="settings-section-title">Support &amp; policies</strong>
        <Row title="Safety & legal" detail="Terms, privacy, community and creator rules" onClick={() => setSettingsDetail('policyReview')} />
        <Row title="Report a problem" detail="Send a private beta report to Fameverse" onClick={() => window.dispatchEvent(new Event('fameverse:open-feedback'))} />
        <Row title="Sign out" detail="Sign out of this Fameverse account" danger onClick={signOut} />
      </div>
      </>}
    </section>
  )
}
