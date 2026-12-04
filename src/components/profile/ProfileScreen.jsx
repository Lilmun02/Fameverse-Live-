import { useEffect, useState } from 'react'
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

const EMPTY_GIFTER_STATS = Object.freeze({ totalCoinsSent: 0, giftCount: 0, level: 1 })

export default function ProfileScreen({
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
}) {
  const [gifterStats, setGifterStats] = useState(EMPTY_GIFTER_STATS)

  useEffect(() => {
    let active = true
    loadGifterStats(profile?.id)
      .then((stats) => {
        if (active) setGifterStats(stats)
      })
      .catch(() => {
        if (active) setGifterStats(EMPTY_GIFTER_STATS)
      })
    return () => { active = false }
  }, [profile?.id])

  const openProfileMode = (mode) => {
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

  if (profileMode !== 'settings') return null
  if (policyPage) return <LegalPage page={legalPages[policyPage]} onBack={() => setPolicyPage(null)} />
  if (settingsDetail==='policyReview')return <PolicyReview key={session.user.id} userId={session.user.id} onBack={()=>setSettingsDetail(null)}/>
  if (settingsDetail==='giftBadges') return <GiftBadgesSettings gifterStats={gifterStats} onBack={()=>setSettingsDetail(null)}/>
  if (settingsDetail) return <SettingsDetail type={settingsDetail} userId={session.user.id} email={session.user.email} recovery={recovery} onBack={() => setSettingsDetail(null)} />

  return (
    <SettingsHome
      session={session}
      openProfileMode={openProfileMode}
      setSettingsDetail={setSettingsDetail}
      setPolicyPage={setPolicyPage}
      signOut={signOut}
    />
  )
}
