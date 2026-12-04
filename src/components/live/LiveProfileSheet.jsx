import { isPrivilegedIdentityRole } from '../../services/accountRoles.js'
import GifterBadge from '../profile/GifterBadge.jsx'
import ProfileLayout from '../profile/ProfileLayout.jsx'
import ProfileCounts from '../profile/ProfileCounts.jsx'
import ProfilePageFrame from '../profile/ProfilePageFrame.jsx'

function stopLiveTap(event) {
  event.stopPropagation()
}

function initialFor(name) {
  return String(name || 'F').trim().charAt(0).toUpperCase() || 'F'
}

export default function LiveProfileSheet({ sheet, currentUserId, followNetwork }) {
  if (!sheet?.isOpen) return null

  const profile = sheet.profile
  const isSelf = Boolean(currentUserId && sheet.userId === currentUserId)
  const isFollowing = Boolean(followNetwork?.following?.some((item) => item.id === sheet.userId))
  const isFollower = Boolean(followNetwork?.followers?.some((item) => item.id === sheet.userId))
  const busy = followNetwork?.busyTargetId === sheet.userId
  const hideGifterBadge = isPrivilegedIdentityRole(profile?.accountRole)
  const relationshipLabel = isFollowing && isFollower
    ? 'Friends'
    : isFollowing
      ? 'Following'
      : isFollower
        ? 'Follow Back'
        : 'Follow'

  const toggleFollow = async () => {
    if (isSelf || !sheet.userId || busy) return
    await followNetwork?.toggleFollow?.(sheet.userId)
    sheet.refresh?.()
  }

  return (
    <ProfilePageFrame userId={sheet.userId} onClose={sheet.close}>{back=>sheet.status==='ready' && profile?.id===sheet.userId ? (
      <ProfileLayout userId={profile.id} viewerId={currentUserId} displayName={profile.displayName} username={profile.username?'@'+profile.username:''}
        initial={initialFor(profile.displayName)} avatar={profile.avatarUrl} bio={profile.bio||'No bio yet.'} topAction={back}
        connections={<ProfileCounts following={profile.followingCount} followers={profile.followerCount}/>}
        badge={profile.totalCoinsSent > 0 && !hideGifterBadge && (
              <GifterBadge level={profile.gifterLevel} size="small" totalCoinsSent={profile.totalCoinsSent} />
            )}>
            {profile.giftCount!=null && <div className="fv-profile-gift-stat" aria-label="Lifetime gifts sent"><strong>{profile.giftCount.toLocaleString()}</strong><span>Gifts Sent</span></div>}
            {sheet.roomId && <div className={`fv-live-profile-room-stats ${isSelf ? 'is-self' : ''}`} aria-label="Activity in this Live">
              <span><b>{Math.max(0, Number(profile.roomGiftCount || 0)).toLocaleString()}</b><small>Gifts Sent</small></span>
              {!isSelf && (
                <span><b>{Math.max(0, Number(profile.roomFameTaps || 0)).toLocaleString()}</b><small>FameTaps</small></span>
              )}
            </div>}
            {!isSelf && (
              <button type="button" className={`fv-live-profile-follow ${isFollowing ? 'is-following' : ''} ${isFollowing && isFollower ? 'is-friend' : ''}`} disabled={busy} onClick={toggleFollow}>
                {busy ? '…' : relationshipLabel}
              </button>
            )}
      </ProfileLayout>
    ) : <section className="fv-public-state">{back}<p role="status">{sheet.status==='missing'?'This profile is no longer available.':sheet.status==='error'?'Could not load this profile.':'Loading profile…'}</p>{sheet.status==='error'&&<button onClick={sheet.refresh}>Try again</button>}</section>}</ProfilePageFrame>
  )
}
