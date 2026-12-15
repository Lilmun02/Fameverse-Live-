import { CompactGiftIcon, CompactRoseIcon, LiveSupporters, RankTrigger } from './CompactLiveControls.jsx'
import { useEffect, useRef, useState } from 'react'
import Fameboard from '../discover/Fameboard.jsx'
import {readFameboard} from '../../services/discovery/fameboard.js'
import { useLiveProfileSheet } from '../../hooks/useLiveProfileSheet.js'
import LiveGiftTray from '../gifts/LiveGiftTray.jsx'
import CohostSheet from './CohostSheet.jsx'
import { COHOST_ENABLED } from '../../config/cohostRelease.js'
import CohostVideoTile from './CohostVideoTile.jsx'
import EndLiveSummaryPanel from './EndLiveSummaryPanel.jsx'
import LiveProfileSheet from './LiveProfileSheet.jsx'
import LiveViewerSheet from './LiveViewerSheet.jsx'
import PreLiveSetupPanel from './PreLiveSetupPanel.jsx'
import { visibleChat } from '../../services/live/giftChatText.js'

function compactCount(value) {
  const count = Math.max(0, Number(value) || 0)
  if (count < 1000) return String(count)
  if (count < 1_000_000) return `${(count / 1000).toFixed(count >= 10_000 ? 0 : 1).replace('.0', '')}K`
  return `${(count / 1_000_000).toFixed(count >= 10_000_000 ? 0 : 1).replace('.0', '')}M`
}

function initialFor(value) {
  return String(value || 'F').trim().charAt(0).toUpperCase() || 'F'
}

function ViewerIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" />
      <circle cx="12" cy="12" r="2.8" />
    </svg>
  )
}

export default function HostLiveV2({ roomId,
  isLive,
  mediaStream,
  cameraOff,
  activeVideoSlot,
  videoSlotFacing,
  videoPrimaryRef,
  videoSecondaryRef,
  displayName,
  username,
  initial,
  avatarUrl,
  viewerCount,
  tapCount,
  isStartingLive,
  startLive,
  liveSetup,
  sessionSummary,
  setGiftTrayOpen,
  micMuted,
  toggleMic,
  toggleCamera,
  flipCamera,
  shareRoom,
  liveMessages,
  commentText,
  setCommentText,
  submitComment,
  giftTrayOpen,
  coins,
  sendGift,
  addTestCoins,
  cohostTrayOpen,
  setCohostTrayOpen,
  cohost,
  currentUserId,
  followNetwork,
}) {
  const [fMenuOpen, setFMenuOpen] = useState(false)
  const [preferredGiftId,setPreferredGiftId]=useState(null)
  const [board,setBoard]=useState(false)
  const [viewerSheetOpen, setViewerSheetOpen] = useState(false)
  const chatRef = useRef(null)
  const profileSheet = useLiveProfileSheet(roomId)
  const cohostStream = cohost?.remoteStream || null

  useEffect(() => {
    const node = chatRef.current
    if (node) node.scrollTop = node.scrollHeight
  }, [liveMessages])

  useEffect(() => {
    if (!isLive) setFMenuOpen(false)
  }, [isLive])

  if (!isLive && sessionSummary.summary) {
    return <EndLiveSummaryPanel summary={sessionSummary.summary} onDone={sessionSummary.dismissSummary} />
  }

  if (!isLive) {
    return (
      <PreLiveSetupPanel
        displayName={displayName}
        username={username}
        initial={initial}
        draft={liveSetup.draft}
        updateField={liveSetup.updateField}
        toggleWishlistGift={liveSetup.toggleWishlistGift}
        beginLive={() => liveSetup.beginLive(startLive)}
        isStartingLive={isStartingLive}
      />
    )
  }

  const openRoseTray = () => { setPreferredGiftId('rose'); setGiftTrayOpen(true) }
  const openGiftTray = () => { setPreferredGiftId(null); setGiftTrayOpen(true) }

  return (
    <section className={`fv2-host-live fv-compact-html ${cohostStream ? 'has-cohost' : ''}`} aria-label="Fameverse Live host room">
      <div className="fv2-stage" aria-hidden={cameraOff ? 'true' : 'false'}>
        {mediaStream && !cameraOff ? (
          <>
            <video ref={videoPrimaryRef} className={`fv2-video ${activeVideoSlot === 0 ? 'is-active' : ''} ${videoSlotFacing[0] === 'user' ? 'is-mirrored' : ''}`} autoPlay muted playsInline />
            <video ref={videoSecondaryRef} className={`fv2-video ${activeVideoSlot === 1 ? 'is-active' : ''} ${videoSlotFacing[1] === 'user' ? 'is-mirrored' : ''}`} autoPlay muted playsInline />
          </>
        ) : (
          <div className="fv2-camera-off"><strong>Camera off</strong><span>Your microphone can stay on.</span></div>
        )}
        <CohostVideoTile stream={cohostStream} label={cohost?.activeCohost?.displayName || 'Co-host'} />
      </div>

      <header className="fv2-topbar">
        <div className="fv2-identity">
          <button type="button" className="fv2-avatar-button" onClick={() => profileSheet.open(currentUserId)} aria-label={`Open ${displayName} profile`}>
            <span className="fv2-avatar">
              {avatarUrl ? <img src={avatarUrl} alt="" /> : <span>{initial}</span>}
            </span>
          </button>
          <span className="fv2-identity-copy">
            <span className="fv2-name-row">
              <strong>{displayName}</strong>
              <span className="fv2-live-badge">LIVE</span>
            </span>
            <small>{liveSetup.active?.title || 'Live session'}</small>
          </span>
        </div>

        <LiveSupporters roomId={roomId} viewers={cohost?.viewers||[]} onOpen={()=>setViewerSheetOpen(true)}/>
        <div className="fv2-top-actions">
          <button type="button" className="fv2-stats" onClick={() => setViewerSheetOpen(true)} aria-label={`${tapCount} Fame taps and ${viewerCount} viewers`}>
            <span className="fv2-famtaps"><b>F</b>{compactCount(tapCount)}</span>
            <span className="fv2-stat-divider" />
            <span className="fv2-viewers"><ViewerIcon />{compactCount(viewerCount)}</span>
          </button>
          <button type="button" className="fv2-end" aria-label="End Live" disabled={isStartingLive} onClick={startLive}>×</button>
        </div>
        <RankTrigger onClick={()=>setBoard(true)}/>
      </header>

      {liveMessages.length > 0 && (
        <div className="fv2-chat" ref={chatRef} aria-label="Live comments">
          {visibleChat(liveMessages).map((item) => {
            const level = Math.max(1, Number(item.gifterLevel || 1))
            const canOpenProfile = Boolean(item.userId)
            return (
              <div className={`fv2-chat-line ${item.kind === 'gift' ? 'is-gift' : ''}`} key={item.id}>
                <button
                  type="button"
                  className="fv2-chat-profile"
                  disabled={!canOpenProfile}
                  onClick={() => canOpenProfile && profileSheet.open(item.userId)}
                  aria-label={canOpenProfile ? `Open ${item.user} profile` : undefined}
                >
                  <span className="fv2-chat-avatar">{initialFor(item.user)}</span>
                </button>
                <span className="fv2-chat-copy">
                  <span className="fam-chat-identity">
                    <strong>{item.user}</strong>
                    {level > 1 && <span className="fam-gifter-level" aria-label={`Gift level ${level}`}>Lv. {level}</span>}
                  </span>
                  <span className="fv2-chat-text">{item.text}</span>
                </span>
              </div>
            )
          })}
        </div>
      )}

      {fMenuOpen && (
        <div className="fv2-f-menu" role="menu" aria-label="F menu">
          <button type="button" onClick={()=>{setBoard(true);setFMenuOpen(false)}}>Ranks</button>
          <button type="button" disabled={!roomId} onClick={() => void shareRoom()}>Share Live</button>
          <button type="button" onClick={flipCamera}>Flip camera</button>
          <button type="button" onClick={toggleMic}>{micMuted ? 'Unmute mic' : 'Mute mic'}</button>
          <button type="button" onClick={toggleCamera}>{cameraOff ? 'Turn camera on' : 'Turn camera off'}</button>
          {COHOST_ENABLED && <button type="button" onClick={() => { setFMenuOpen(false); setCohostTrayOpen(true) }}>Co-host</button>}
        </div>
      )}

      <form className="fv2-composer" onSubmit={submitComment}>
        <div className="fv2-comment-entry">
          <input value={commentText} onChange={(event) => setCommentText(event.target.value)} maxLength={160} enterKeyHint="send" placeholder="Say something..." aria-label="Add comment" />
          {commentText.trim()&&<button className="fv-compact-inline-send" type="submit" aria-label="Send comment">↑</button>}
        </div>
        <button type="button" className="fv2-control fv2-rose" aria-label="Open Rose gift" onClick={openRoseTray}><CompactRoseIcon/></button>
        <button type="button" className="fv2-control" aria-label="Open gifts" onClick={openGiftTray}><CompactGiftIcon/></button>
        <button type="button" className={`fv2-f-button ${fMenuOpen ? 'is-open' : ''}`} aria-label="Open F menu" aria-expanded={fMenuOpen} onClick={() => setFMenuOpen((open) => !open)}>F</button>
      </form>

      <LiveViewerSheet open={viewerSheetOpen} onClose={() => setViewerSheetOpen(false)} viewers={cohost?.viewers || []} onOpenIdentity={(userId) => { setViewerSheetOpen(false); profileSheet.open(userId) }} />
      <LiveProfileSheet sheet={profileSheet} currentUserId={currentUserId} followNetwork={followNetwork} />
      {board&&<Fameboard load={readFameboard} onClose={()=>setBoard(false)}/>}
      {COHOST_ENABLED && <CohostSheet
        open={cohostTrayOpen}
        onClose={() => setCohostTrayOpen(false)}
        shareRoom={shareRoom}
        viewers={cohost?.viewers || []}
        requests={cohost?.requests || []}
        pendingInvite={cohost?.pendingInvite || null}
        activeCohost={cohost?.activeCohost || null}
        onInvite={cohost?.inviteViewer}
        onCancelInvite={cohost?.cancelInvite}
        onAccept={cohost?.acceptRequest}
        onDecline={cohost?.declineRequest}
        onEndCohost={cohost?.endCohost}
      />}
      <LiveGiftTray preferredGiftId={preferredGiftId} open={giftTrayOpen} onClose={() => setGiftTrayOpen(false)} coins={coins} sendGift={sendGift} addTestCoins={addTestCoins} />
    </section>
  )
}
