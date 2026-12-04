import { useState } from 'react'
import ProfileLayout from './ProfileLayout.jsx'
import ProfileCounts from './ProfileCounts.jsx'
import { isPrivilegedIdentityRole } from '../../services/accountRoles.js'
import GifterBadge from './GifterBadge.jsx'
import GifterProgressSection from './GifterProgressSection.jsx'
import ProfileConnections from './ProfileConnections.jsx'

export default function ProfileView({ userId, initial, displayName, username, profile, openProfileMode, followers, following, followerCount, followingCount, busyTargetId, toggleFollow, gifterStats, onOpenProfile }) {
  const [connectionsMode, setConnectionsMode] = useState(null)
  const totalCoinsSent = Math.max(0, Number(gifterStats?.totalCoinsSent || 0))
  const giftCount = Math.max(0, Number(gifterStats?.giftCount || 0))
  const gifterLevel = Math.max(1, Number(gifterStats?.level || 1))
  const hideGifterBadge = isPrivilegedIdentityRole(profile?.account_role)

  return (
    <ProfileLayout userId={userId} viewerId={userId} displayName={displayName} username={username} initial={initial} avatar={profile?.avatar_url}
      bio={profile?.bio || 'Add a bio so people know what you are about.'}
      topAction={<button type="button" className="fv-profile-settings" onClick={() => openProfileMode('settings')}>Settings</button>}
      connections={<ProfileCounts following={followingCount} followers={followerCount} onOpen={setConnectionsMode}/>}
      badge={totalCoinsSent > 0 && !hideGifterBadge && (
        <GifterBadge level={gifterLevel} size="small" totalCoinsSent={totalCoinsSent} />
      )}>

        <div className="fv-profile-gift-stat" aria-label="Lifetime gifts sent">
          <strong>{giftCount.toLocaleString()}</strong>
          <span>Gifts Sent</span>
        </div>

        <ProfileConnections onOpenProfile={onOpenProfile} mode={connectionsMode} onMode={setConnectionsMode} followers={followers} following={following} busyTargetId={busyTargetId} toggleFollow={toggleFollow} onClose={() => setConnectionsMode(null)} />

        <GifterProgressSection gifterStats={gifterStats} />

        <button type="button" className="fv-studio-row" onClick={() => openProfileMode('studio')}><div><span>CREATOR TOOLS</span><strong>Creator Studio</strong></div><b>›</b></button>
    </ProfileLayout>
  )
}
