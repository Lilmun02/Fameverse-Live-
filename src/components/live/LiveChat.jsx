import { CompactGiftIcon, CompactRoseIcon } from './CompactLiveControls.jsx'
import { useEffect, useRef } from 'react'
import { visibleChat } from '../../services/live/giftChatText.js'

function initialFor(user) {
  return String(user || 'F').trim().charAt(0).toUpperCase() || 'F'
}

function stopLiveTap(event) {
  event.stopPropagation()
}

function giftCountLabel(quantity) {
  const count = Math.max(1, Number(quantity) || 1)
  return `${count.toLocaleString()} ${count === 1 ? 'gift' : 'gifts'}`
}

export default function LiveChat({
  liveMessages,
  commentText,
  setCommentText,
  submitComment,
  onGiftClick = null,
  onRoseClick = null,
  compactLayout = false,
  onOpenIdentity = null,
}) {
  const chatScrollRef = useRef(null)

  useEffect(() => {
    const chatNode = chatScrollRef.current
    if (!chatNode) return
    chatNode.scrollTop = chatNode.scrollHeight
  }, [liveMessages])

  const preventKeyboardSubmit = (event) => {
    if (event.key === 'Enter') event.preventDefault()
  }

  return (
    <>
      {liveMessages.length > 0 && (
        <div ref={chatScrollRef} className="fam-chat-stack fv-live-chat-feed" aria-label="Live comments">
          {visibleChat(liveMessages).map((item) => {
            const identityEnabled = Boolean(item.userId && onOpenIdentity)
            const level = Math.max(1, Number(item.gifterLevel || 1))

            if (item.kind === 'gift') {
              return (
                <div className="fam-chat-line is-gift" key={item.id}>
                  <button
                    type="button"
                    className="fv-gifter-bubble"
                    disabled={!identityEnabled}
                    onPointerDown={stopLiveTap}
                    onClick={() => identityEnabled && onOpenIdentity(item.userId)}
                    aria-label={identityEnabled ? `Open ${item.user} profile, ${giftCountLabel(item.quantity)}` : giftCountLabel(item.quantity)}
                  >
                    <span className="fam-chat-avatar" aria-hidden="true">{initialFor(item.user)}</span>
                    <span className="fv-gifter-bubble-copy">
                      <span className="fam-chat-identity">
                        <span className="fam-gifter-level" aria-label={`Gift level ${level}`}>Lv. {level}</span>
                        <strong>{item.user}</strong>
                      </span>
                      <small>{item.text || giftCountLabel(item.quantity)}</small>
                    </span>
                    <span className="fv-gifter-bubble-chevron" aria-hidden="true">›</span>
                  </button>
                </div>
              )
            }

            return (
              <div className="fam-chat-line" key={item.id}>
                <button
                  type="button"
                  className="fam-chat-avatar"
                  disabled={!identityEnabled}
                  onPointerDown={stopLiveTap}
                  onClick={() => identityEnabled && onOpenIdentity(item.userId)}
                  aria-label={identityEnabled ? `Open ${item.user} profile` : undefined}
                >
                  {initialFor(item.user)}
                </button>
                <div className="fam-chat-copy">
                  <div className="fam-chat-identity">
                    <span className="fam-gifter-level" aria-label={`Gift level ${level}`}>Lv. {level}</span>
                    {identityEnabled ? (
                      <button
                        type="button"
                        className="fam-chat-identity-button"
                        onPointerDown={stopLiveTap}
                        onClick={() => onOpenIdentity(item.userId)}
                      >
                        <strong>{item.user}</strong>
                      </button>
                    ) : (
                      <strong>{item.user}</strong>
                    )}
                  </div>
                  <span className="fam-chat-message">{item.text}</span>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {compactLayout?<form className="fv-compact-composer" onSubmit={submitComment} onPointerDown={stopLiveTap}>
        <div className="fv-compact-entry"><input value={commentText} onChange={event=>setCommentText(event.target.value)} enterKeyHint="send" maxLength={160} placeholder="Type…" aria-label="Add comment"/>{commentText.trim()&&<button type="submit" className="fv-compact-inline-send" aria-label="Send comment">↑</button>}</div>
        {onRoseClick&&<button type="button" className="fv-compact-quick" aria-label="Open Rose gift" onClick={onRoseClick}><CompactRoseIcon/></button>}
        {onGiftClick&&<button type="button" className="fv-compact-quick" aria-label="Open gifts" onClick={onGiftClick}><CompactGiftIcon/></button>}
      </form>:<form
        className="fam-comment-composer fv-live-composer"
        onSubmit={submitComment}
        onPointerDown={stopLiveTap}
      >
        <div className="fv-live-comment-entry">
          <input
            value={commentText}
            onChange={(event) => setCommentText(event.target.value)}
            onKeyDown={preventKeyboardSubmit}
            enterKeyHint="done"
            maxLength={160}
            placeholder="Say something…"
            aria-label="Add comment"
          />
        </div>
        {onGiftClick && (
          <button
            type="button"
            className="fv-live-gift-button"
            aria-label="Open gifts"
            onPointerDown={stopLiveTap}
            onClick={onGiftClick}
          >
            🎁
          </button>
        )}
        <button
          className="fv-live-send-button"
          type="submit"
          aria-label="Send comment"
          disabled={!commentText.trim()}
          onPointerDown={stopLiveTap}
        >
          ↑
        </button>
      </form>}
    </>
  )
}
