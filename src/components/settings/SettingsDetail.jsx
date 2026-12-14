import SettingsPage from './SettingsPage.jsx'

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
    body: 'See what other members can view.',
    rows: () => [['Profile visibility', 'Visible to signed-in Fameverse users'], ['Followers & Following lists', 'Private — only you can open them. Visitors see counts only.'], ['Live visibility', 'Active rooms appear in discovery'], ['Direct messages', 'Unavailable on web']],
  },
}

export default function SettingsDetail({ type, email, onBack, recovery }) {
  const content = contentByType[type]
  if (!content) return null

  return (
    <SettingsPage title={content.title} onBack={onBack}>
      <p className="fv-settings-note">{content.body}</p>
      <div className="fv-settings-data-group">
        {content.rows(email).map(([label, value]) => (
          <div key={label}><span>{label}</span><strong>{value}</strong></div>
        ))}
      </div>
      {type==='account'&&recovery&&<div className="fv-settings-action-card">
        <b>Password</b>
        <p>We’ll email a secure reset link to {email}.</p>
        <button type="button" className="fv-settings-secondary" disabled={recovery.busy} onClick={()=>recovery.requestReset(email)}><span><b>{recovery.busy?'Sending…':'Send password reset email'}</b></span></button>
        {recovery.message&&<p role="status">{recovery.message}</p>}
      </div>}
    </SettingsPage>
  )
}
