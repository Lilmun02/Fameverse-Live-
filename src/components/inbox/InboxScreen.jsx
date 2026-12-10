import {useState} from 'react'
import InboxFeedback from './InboxFeedback.jsx'
const dateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
const KIND_LABEL = { update: 'App update', progression: 'Creator progression', badge: 'Badge' }

function when(value) {
  const t = Date.parse(value || '')
  return Number.isFinite(t) ? dateFormat.format(t) : ''
}

function PolicyNotice({ policy, onReviewPolicy }) {
  if (!policy || policy.status === 'unknown') return null
  const restricted = policy.status === 'restricted'
  return (
    <article className="fv-inbox-policy" data-testid="inbox-policy">
      <span>SAFETY &amp; POLICY</span>
      <h3>{restricted ? 'Policy access restricted' : 'Policy response needed'}</h3>
      <p>{restricted ? 'Your account has limited feature access. Review the agreement or contact support.' : 'Review the current Fameverse agreement. Your access depends on the server policy.'}</p>
      {policy.deadline && !restricted && <small>Notice deadline: {when(policy.deadline)}</small>}
      <button type="button" onClick={onReviewPolicy}>Review agreement</button>
    </article>
  )
}

export default function InboxScreen({ userId, inbox, initial, setTab, standalone, installPwa, onReviewPolicy, onOpenAlerts }) {
  const { status, notices, policy, readIds, unreadCount, refresh, markRead } = inbox
  const [page,setPage]=useState(null)
  const filtered=notices.filter(n=>page==='system'?n.kind==='update':page==='alerts'?n.kind!=='update':false)
  const hasUnreadNotices = filtered.some(n=>!readIds.has(n.id))
  const unreadFor=key=>notices.filter(n=>(key==='system'?n.kind==='update':n.kind!=='update')&&!readIds.has(n.id)).length
  function openPage(value){setPage(value);const el=document.querySelector('.fv-native-page-scroll');if(el)el.scrollTop=0}
  const title={system:'System notifications',alerts:'Alerts',appFeedback:'App feedback',supportFeedback:'Support feedback'}[page]
  return (
    <section className="fv-home fv-inbox" aria-labelledby="fv-inbox-title">
      <header className="fv-home-topbar">
        <button type="button" className="fv-wordmark" onClick={() => setTab('home')} aria-label="Fameverse home">FAMEVERSE</button>
        <div className="fv-home-actions">
          {!standalone && <button type="button" className="fv-install" onClick={installPwa}>Install</button>}
          <button type="button" className="fv-avatar-button" onClick={() => setTab('profile')} aria-label="Open profile">{initial}</button>
        </div>
      </header>

      <div className="fv-home-intro">
        <span>PRIVATE</span>
        <h1 id="fv-inbox-title">Inbox</h1>
        <p>System notices for your account. {unreadCount ? `${unreadCount} unread.` : 'All caught up.'}</p>
      </div>

      {!page&&<>
        <PolicyNotice policy={policy} onReviewPolicy={onReviewPolicy} />
        <div className="settings-section" aria-label="Inbox categories">
          {[['system','System notifications','Improvements, stability, updates and announcements'],['alerts','Alerts','Account and badge notices'],['appFeedback','App feedback','Report an app issue or suggestion'],['supportFeedback','Support feedback','Contact support and view your submitted requests']].map(([key,label,detail])=><button key={key} type="button" className="settings-row" onClick={()=>openPage(key)}><span><b>{label}</b><small>{detail}</small></span>{['system','alerts'].includes(key)&&unreadFor(key)>0&&<strong>{unreadFor(key)}</strong>}<i>›</i></button>)}
        </div>
        {status==='error'&&<p role="alert">Inbox temporarily unavailable. <button onClick={refresh}>Retry</button></p>}
        <button type="button" className="fv-inbox-alerts" onClick={onOpenAlerts}>Notification settings ›</button>
      </>}
      {page&&<button className="account-back" type="button" onClick={()=>openPage(null)}>← Inbox</button>}
      {page==='alerts'&&<PolicyNotice policy={policy} onReviewPolicy={onReviewPolicy}/>}
      {['appFeedback','supportFeedback'].includes(page)&&<InboxFeedback key={userId+page} userId={userId} support={page==='supportFeedback'}/>}
      {['system','alerts'].includes(page)&&

      <section className="fv-home-section" aria-label={title}>
        <div className="fv-inbox-heading">
          <h2>{title}</h2>
          <div>
            {hasUnreadNotices && <button type="button" onClick={()=>markRead(filtered.map(n=>n.id))}>Mark all read</button>}
            <button type="button" onClick={refresh} aria-label="Refresh inbox">Refresh</button>
          </div>
        </div>
        {status === 'error' && <p role="alert">System notices are temporarily unavailable. <button type="button" onClick={refresh}>Retry</button></p>}
        {(status === 'loading' || status === 'idle') && !filtered.length && <p role="status">Loading your inbox…</p>}
        {status === 'ready' && !notices.length && <p>No notices right now.</p>}
        <ul className="fv-inbox-list">
          {filtered.map((n) => {
            const unread = !readIds.has(n.id)
            return (
              <li key={n.id}>
                <button type="button" className={unread ? 'unread' : ''} aria-label={`${unread ? 'Unread: ' : ''}${n.title}`} onClick={() => markRead([n.id])}>
                  <span className="fv-inbox-meta">{KIND_LABEL[n.kind] || 'Notice'}{when(n.publishedAt) && ` · ${when(n.publishedAt)}`}{n.version && ` · ${n.version}`}</span>
                  <strong>{n.title}</strong>
                  {n.summary && <p>{n.summary}</p>}
                  {unread && <i aria-hidden="true" />}
                </button>
              </li>
            )
          })}
        </ul>
        <button type="button" className="fv-inbox-alerts" onClick={onOpenAlerts}>Notification settings ›</button>
      </section>}
    </section>
  )
}
