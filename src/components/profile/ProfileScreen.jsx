import { useEffect, useState } from 'react'
import { renderAccountProfile } from './accountProfileBoundary.jsx'
import { legalPages } from '../../config/legal.js'
import { loadGifterStats } from '../../services/gifterLevels.js'
import CreatorStudio from './CreatorStudio.jsx'
import ProfileEdit from './ProfileEdit.jsx'
import ProfileView from './ProfileView.jsx'
import LegalPage from '../settings/LegalPage.jsx'
import SettingsDetail from '../settings/SettingsDetail.jsx'
import SettingsHome from '../settings/SettingsHome.jsx'
import PolicyReview from '../settings/PolicyReview.jsx'
import GiftBadgesSettings from '../settings/GiftBadgesSettings.jsx'
import NotificationSettings from '../settings/NotificationSettings.jsx'
import LivePreferences from '../settings/LivePreferences.jsx'
import CoinStore from '../settings/CoinStore.jsx'
import WalletHistory from '../settings/WalletHistory.jsx'
import WalletOverview from '../settings/WalletOverview.jsx'
import FirstVerse from '../settings/FirstVerse.jsx'
import CreatorVerification from '../settings/CreatorVerification.jsx'
import { loadAccountRole, isPrivilegedIdentityRole } from '../../services/accountRoles.js'

const EMPTY_GIFTER_STATS = Object.freeze({ totalCoinsSent: 0, giftCount: 0, level: 1 })

// Account-bound state must unmount before a different account can render.
// In particular, never carry the previous account's owner role or wallet UI.
export default function ProfileScreen(props) {
  return renderAccountProfile(AccountProfileScreen, props)
}

function AccountProfileScreen({
  profileMode, onOpenProfile,
  setProfileMode,
  policyPage,
  setPolicyPage,
  settingsDetail,
  setSettingsDetail,
  creatorTab,
  setCreatorTab,
  session,
  profile,
  displayName,
  username,
  initial,
  joinedLabel,
  shareRoom,
  profileDraft,
  setProfileDraft,
  saveProfile,
  profileBusy,
  signOut,
  setTab,
  followNetwork,
  recovery,
  inbox,
  liveSetup,
}) {
  const [gifterStats, setGifterStats] = useState(EMPTY_GIFTER_STATS)
  const [returnToWallet,setReturnToWallet]=useState(false)

  useEffect(() => { window.scrollTo(0, 0) }, [settingsDetail])
  useEffect(() => {
    let active = true
    loadGifterStats(session?.user?.id)
      .then((stats) => {
        if (active) setGifterStats(stats)
      })
      .catch(() => {
        if (active) setGifterStats(EMPTY_GIFTER_STATS)
      })
    return () => { active = false }
  }, [session?.user?.id])

  const [isOwner, setIsOwner] = useState(false)
  useEffect(() => {
    let active = true
    loadAccountRole(session?.user?.id).then((role) => { if (active) setIsOwner(isPrivilegedIdentityRole(role)) }).catch(() => {})
    return () => { active = false }
  }, [session?.user?.id])

  const openProfileMode = (mode) => {
    setReturnToWallet(false)
    setPolicyPage(null)
    setSettingsDetail(null)
    setProfileMode(mode)
  }

  if (profileMode === 'view') {
    return (
      <ProfileView userId={session?.user?.id} onOpenProfile={onOpenProfile}
        initial={initial}
        displayName={displayName}
        username={username}
        profile={profile}
        joinedLabel={joinedLabel}
        openProfileMode={openProfileMode}
        shareRoom={shareRoom}
        creatorTab={creatorTab}
        setCreatorTab={setCreatorTab}
        followers={followNetwork.followers}
        following={followNetwork.following}
        followerCount={followNetwork.followerCount}
        followingCount={followNetwork.followingCount}
        busyTargetId={followNetwork.busyTargetId}
        toggleFollow={followNetwork.toggleFollow}
        gifterStats={gifterStats}
        inboxUnread={inbox?.unreadCount || 0}
        openInbox={() => setTab('inbox')}
      />
    )
  }

  if (profileMode === 'studio') {
    return (
      <CreatorStudio
        openProfileMode={openProfileMode}
        setTab={setTab}
        setCreatorTab={setCreatorTab}
        setProfileMode={setProfileMode}
      />
    )
  }

  if (profileMode === 'edit') {
    return (
      <ProfileEdit
        openProfileMode={openProfileMode}
        profileDraft={profileDraft}
        setProfileDraft={setProfileDraft}
        saveProfile={saveProfile}
        profileBusy={profileBusy}
        profile={profile}
        initial={initial}
        displayName={displayName}
      />
    )
  }

  if (profileMode !== 'settings' || !session?.user?.id) return null
  if (policyPage) return <LegalPage page={legalPages[policyPage]} onBack={() => setPolicyPage(null)} />
  if (settingsDetail==='policyReview')return <PolicyReview key={session.user.id} userId={session.user.id} onBack={()=>setSettingsDetail(null)} onDecisionVerified={inbox?.refresh}/>
  if (settingsDetail==='notifications') return <NotificationSettings onBack={()=>setSettingsDetail(null)} onOpenInbox={()=>setTab('inbox')}/>
  if (settingsDetail==='livePreferences') return <LivePreferences key={session.user.id} userId={session.user.id} onSaved={liveSetup?.applySaved} onBack={()=>setSettingsDetail(null)}/>
  if (settingsDetail==='wallet') return <WalletOverview isOwner={isOwner} key={session.user.id} userId={session.user.id} onBack={()=>setSettingsDetail(null)} onNavigate={next=>{setReturnToWallet(true);setSettingsDetail(next)}}/>
  if (settingsDetail==='coinStore') return <CoinStore key={session.user.id} userId={session.user.id} backLabel={returnToWallet?'Back to Wallet':'Back to Settings'} onBack={()=>{setSettingsDetail(returnToWallet?'wallet':null);setReturnToWallet(false)}}/>
  if (['giftEarnings','giftPurchases','giftTransactions'].includes(settingsDetail)) return <WalletHistory key={session.user.id+settingsDetail} userId={session.user.id} type={settingsDetail} onBack={()=>setSettingsDetail(null)}/> 
  if (settingsDetail==='firstVerse') return <FirstVerse userId={session.user.id} isOwner={isOwner} onBack={()=>setSettingsDetail(null)} onReviewPolicy={()=>setSettingsDetail('policyReview')}/>
  if (settingsDetail==='creatorVerification') return <CreatorVerification key={session.user.id} userId={session.user.id} onBack={()=>setSettingsDetail(null)} onFirstVerse={()=>setSettingsDetail('firstVerse')}/>
  if (settingsDetail==='giftBadges') return <GiftBadgesSettings gifterStats={gifterStats} onBack={()=>setSettingsDetail(null)}/>
  if (settingsDetail) return <SettingsDetail type={settingsDetail} email={session.user.email} recovery={recovery} onBack={() => setSettingsDetail(null)} />

  return (
    <SettingsHome
      displayName={displayName} username={username}
      session={session}
      openProfileMode={openProfileMode}
      isOwner={isOwner}
      setSettingsDetail={next=>{setReturnToWallet(false);setSettingsDetail(next)}}
      signOut={signOut}
    />
  )
}
