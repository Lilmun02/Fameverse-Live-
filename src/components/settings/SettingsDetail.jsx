import SystemNotices from '../home/SystemNotices.jsx'

const contentByType = {
  account: {
    eyebrow: 'ACCOUNT',
    title: 'Account details',
    body: 'Your Fameverse beta account is active and connected to the Fameverse backend.',
    rows: (email) => [['Email', email], ['Account status', 'Active beta account']],
  },
  privacyControls: {
    eyebrow: 'PRIVACY',
    title: 'Privacy controls',
    body: 'These controls are intentionally limited during the private beta. The production privacy center will add audience, discoverability, blocking, and data controls.',
    rows: () => [['Profile visibility', 'Visible to signed-in Fameverse users'], ['Followers & Following lists', 'Private — only you can open them. Visitors see counts only.'], ['Live visibility', 'Active rooms appear in discovery'], ['Direct messages', 'Not enabled in this PWA']],
  },
  notifications: {
    eyebrow: 'NOTIFICATIONS',
    title: 'Notifications',
    body: 'Published in-app notices appear here. Device push is not enabled in this PWA.',
    rows: () => [],
  },
}

export default function SettingsDetail({ type, email, userId, onBack, recovery }) {
  const content = contentByType[type]
  if (!content) return null

  return (
    <section className="panel full-panel account-panel">
      <button className="account-back" onClick={onBack}>← Settings</button>
      <span className="eyebrow">{content.eyebrow}</span>
      <h2>{content.title}</h2>
      <p className="settings-detail-copy">{content.body}</p>
      {type==='notifications'&&<SystemNotices userId={userId}/>}
      {type==='account'&&recovery&&<div className="settings-info-card">
        <b>Password</b>
        <p>We’ll email a secure reset link to {email}.</p>
        <button type="button" className="settings-row" disabled={recovery.busy} onClick={()=>recovery.requestReset(email)}><span><b>{recovery.busy?'Sending…':'Send password reset email'}</b></span></button>
        {recovery.message&&<p role="status">{recovery.message}</p>}
      </div>}
      <div className="settings-list">
        {content.rows(email).map(([label, value]) => (
          <div key={label}><span>{label}</span><strong>{value}</strong></div>
        ))}
      </div>
    </section>
  )
}
