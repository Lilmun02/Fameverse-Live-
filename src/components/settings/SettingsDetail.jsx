const contentByType = {
  account: {
    eyebrow: 'ACCOUNT',
    title: 'Account details',
    body: 'Manage your sign-in details.',
    rows: (email) => [['Email', email], ['Sign-in method', 'Email and password']],
  },
  privacyControls: {
    eyebrow: 'PRIVACY',
    title: 'Privacy',
    body: 'Manage your account information and see what other members can view.',
    rows: () => [['Profile visibility', 'Visible to signed-in Fameverse users'], ['Followers & Following lists', 'Private — only you can open them. Visitors see counts only.'], ['Live visibility', 'Active rooms appear in discovery'], ['Direct messages', 'Unavailable on web']],
  },
}

export default function SettingsDetail({ type, email, onBack, recovery }) {
  const content = contentByType[type]
  if (!content) return null

  return (
    <section className="panel full-panel account-panel">
      <button className="account-back" onClick={onBack}>← Settings</button>
      <span className="eyebrow">{content.eyebrow}</span>
      <h2>{content.title}</h2>
      <p className="settings-detail-copy">{content.body}</p>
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
