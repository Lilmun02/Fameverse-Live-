import SettingsPage from './SettingsPage.jsx'
import { useEffect, useLayoutEffect, useState } from 'react'
import AdminWithdrawals from './AdminWithdrawals.jsx'
import './settings-pilot.css'
import { loadSettingsBalance } from '../../services/economy/settingsBalance.js'
import { loadFirstVerseStatus } from '../../services/firstVerse.js'

const paths = {
  profile:'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8',
  lock:'M5 11h14v10H5z M8 11V7a4 4 0 0 1 8 0v4',
  wallet:'M20 7H5a2 2 0 0 1 0-4h13 M3 5v14a2 2 0 0 0 2 2h15V7 M20 11h-5v6h5',
  plus:'M12 5v14 M5 12h14',
  bank:'M3 9h18L12 3 3 9 M5 11v7 M12 11v7 M19 11v7 M3 21h18',
  earnings:'M3 3v18h18 M7 15l5-5 3 3 6-7',
  receipt:'M6 3h12v18l-3-2-3 2-3-2-3 2z M9 8h6 M9 12h6',
  transfer:'M4 7h16 M16 3l4 4-4 4 M20 17H4 M8 13l-4 4 4 4',
  shield:'M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z M9 12l2 2 4-4',
  bell:'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M10 21h4',
  badge:'M12 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12 M8 14l-2 8 6-3 6 3-2-8',
  help:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20 M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2 M12 17h.01',
  exit:'M10 3H4v18h6 M9 12h12 M17 8l4 4-4 4'
}
function Icon({name}) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>
}
function Row({ title, detail, onClick, icon, danger = false, testId, children }) {
  return <button type="button" data-testid={testId} className={'fv-settings-item'+(danger?' is-danger':'')} onClick={onClick}>
    <span className="fv-settings-icon"><Icon name={icon}/></span>
    <span className="fv-settings-copy"><b>{title}</b>{detail&&<small>{detail}</small>}{children}</span>
    <svg className="fv-settings-chevron" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m9 5 7 7-7 7"/></svg>
  </button>
}
function Group({title,children}) {
  return <section className="fv-settings-group" aria-label={title}>
    <h3>{title}</h3><div className="fv-settings-list">{children}</div>
  </section>
}

export default function SettingsHome({ session, displayName, username, isOwner = false, openProfileMode, setSettingsDetail, signOut }) {
  const userId = session.user.id
  const [showWithdrawals, setShowWithdrawals] = useState(false)
  const [balance, setBalance] = useState(null)
  const [firstVerse, setFirstVerse] = useState(null)
  useLayoutEffect(() => {
    const page = document.querySelector('.fv-native-page-scroll')
    if (page) page.scrollTop = 0
  }, [showWithdrawals])
  useEffect(() => {
    let active = true
    loadSettingsBalance(userId).then(v => { if (active) setBalance(Number.isSafeInteger(v)&&v>=0?v:-1) }).catch(() => { if (active) setBalance(-1) })
    loadFirstVerseStatus(userId).then(v => { if (active) setFirstVerse(v) }).catch(() => { if (active) setFirstVerse(null) })
    return () => { active = false }
  }, [userId])
  const walletDetail = balance === null ? 'Loading balance…' : balance < 0 ? 'Balance unavailable' : balance.toLocaleString('en-US')+' coins'
  const fvLabel = !firstVerse ? 'View requirements' : !firstVerse.enrolled ? (isOwner ? 'View requirements' : 'Not enrolled') : firstVerse.badgeUnlocked ? 'First Verse unlocked' : firstVerse.completedRequired+' of '+firstVerse.requiredTotal+' complete'

  if(showWithdrawals&&isOwner)return <SettingsPage title="Withdrawals" onBack={()=>setShowWithdrawals(false)} className="fv-withdrawals-page">
    <AdminWithdrawals key={userId} userId={userId}/>
  </SettingsPage>

  return <section className="fv-settings-index" aria-label="Settings">
    <header className="fv-settings-top">
      <button type="button" className="fv-settings-back" aria-label="Back to Profile" onClick={()=>openProfileMode('view')}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m15 5-7 7 7 7"/></svg></button>
      <h2>Settings</h2>
    </header>
    <section className="fv-settings-group fv-account-summary" aria-label="Profile and wallet">
      <button className="fv-account-link" type="button" onClick={()=>openProfileMode('edit')}>
        <span aria-hidden="true">{Array.from(displayName || username || 'F')[0].toUpperCase()}</span>
        <span><b>{displayName || 'My profile'}</b>{username && <small>@{username.replace(/^@/,'')}</small>}</span>
        <strong>Edit profile</strong>
      </button>
      <div className="fv-wallet-shortcuts">
        <button type="button" onClick={()=>setSettingsDetail('wallet')}>
          <span>Wallet</span><b>{walletDetail}</b>
        </button>
        <button type="button" data-testid="settings-coin-store" onClick={()=>setSettingsDetail('coinStore')}>Recharge</button>
      </div>
    </section>
    <Group title="Account">
      <Row icon="lock" title="Account & security" onClick={()=>setSettingsDetail('account')}/>
      <Row icon="shield" title="Privacy" onClick={()=>setSettingsDetail('privacyControls')}/>
      <Row icon="bell" title="Notifications" onClick={()=>setSettingsDetail('notifications')}/>
    </Group>
    <Group title="Wallet activity">
      {isOwner&&<Row icon="bank" title="Withdrawals" onClick={()=>setShowWithdrawals(true)}/>}
      <Row icon="earnings" title="Gift earnings" onClick={()=>setSettingsDetail('giftEarnings')}/>
      <Row icon="receipt" title="Gift purchase history" onClick={()=>setSettingsDetail('giftPurchases')}/>
      <Row icon="transfer" title="Gift transaction history" onClick={()=>setSettingsDetail('giftTransactions')}/>
    </Group>
    <Group title="Creator Studio">
      <Row icon="badge" title="First Verse" detail={fvLabel} testId="settings-first-verse" onClick={()=>setSettingsDetail('firstVerse')}>
        {firstVerse?.enrolled&&<span className="fv-fv-bar" aria-label={Math.round(firstVerse.progress*100)+'% complete'}><span style={{width:Math.round(firstVerse.progress*100)+'%'}}/></span>}
      </Row>
      <Row icon="shield" title="Creator verification" onClick={()=>setSettingsDetail('creatorVerification')}/>
    </Group>
    <Group title="Badges">
      <Row icon="badge" title="Gifter level" onClick={()=>setSettingsDetail('giftBadges')}/>
    </Group>
    <Group title="Support & policies">
      <Row icon="shield" title="Safety & legal" onClick={()=>setSettingsDetail('policyReview')}/>
      <Row icon="help" title="Report a problem" onClick={()=>window.dispatchEvent(new Event('fameverse:open-feedback'))}/>
    </Group>
    <div className="fv-settings-list fv-settings-signout"><Row icon="exit" title="Sign out" danger onClick={signOut}/></div>
  </section>
}
