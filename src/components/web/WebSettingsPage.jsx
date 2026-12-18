import WebSupportMessenger from './WebSupportMessenger.jsx'
import './account-center.css'
import { useState } from 'react'
import { supabase } from '../../services/supabase.js'
import WebWallet from './WebWallet.jsx'

export default function WebSettingsPage({ account }) {
  return <AccountSettings key={account.session?.user?.id} account={account} />
}

function AccountSettings({ account }) {
  const [page, setPage] = useState('Wallet')
  const user = account.session?.user
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [passwordBusy, setPasswordBusy] = useState(false)

  const sendReset = async () => {
    if (!user?.email || passwordBusy) return
    setPasswordBusy(true)
    setNotice('')
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(user.email, {
        redirectTo: 'https://fameverse.app/reset-password',
      })
      setNotice(error ? 'Unable to send a password reset email right now. Try again later.' : 'Password reset email requested. Check your inbox and spam folder.')
    } catch {
      setNotice('Could not reach account security. Try again later.')
    } finally { setPasswordBusy(false) }
  }

  const save = async (event) => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setNotice('')
    try {
      const success = await account.saveProfile(event)
      setNotice(success ? 'Your profile settings were saved.' : 'Profile could not be saved. Check your entries and try again.')
    } finally { setBusy(false) }
  }

  if (account.profile && account.profile.id !== user?.id) return <p role="status">Loading account…</p>
  const name = account.profile?.display_name || account.profile?.username || 'Fameverse member'
  return <div className="fv-settings-page fv-account-center">
    <header><h1>Settings</h1><WebSupportMessenger userId={user.id}/></header>
    <div className="fv-account-columns">
      <div className="fv-account-sidebar">
        <div className="fv-web-identity">
          <span aria-hidden="true">{Array.from(name)[0].toUpperCase()}</span>
          <div><strong>{name}</strong>{account.profile?.username && <small>@{account.profile.username}</small>}</div>
        </div>
        <nav aria-label="Settings sections">
          {['Wallet','Profile','Security'].map(label=>
            <button key={label} type="button" aria-current={page===label?'page':undefined}
              onClick={()=>{setPage(label);setNotice('')}}>{label}</button>)}
        </nav>
      </div>
      <div className="fv-account-content">
      <div hidden={page!=='Wallet'}>
    <WebWallet userId={user?.id} accountRole={account.profile?.id===user?.id ? account.profile?.account_role : null} />
      </div>
    <section hidden={page!=='Security'} className="fv-settings-section">
      <h2>Account identity</h2>
      <p>Signed in as <strong>{account.profile?.display_name || user?.email || 'Fameverse member'}</strong></p>
      <label>Email address<input value={user?.email || ''} readOnly aria-label="Account email address" /></label>
      <p className="fv-settings-hint">Email changes are not available here. Your accounts remain separate.</p>
    </section>
    <section hidden={page!=="Profile"} className="fv-settings-section">
      <h2>Public profile</h2>
      <form onSubmit={save}>
        <label>Display name<input required maxLength={60} value={account.profileDraft.display_name} onChange={(e) => account.setProfileDraft((d) => ({ ...d, display_name: e.target.value }))} /></label>
        <label>Username<input minLength={3} maxLength={30} value={account.profileDraft.username} onChange={(e) => account.setProfileDraft((d) => ({ ...d, username: e.target.value }))} /></label>
        <label>Bio<textarea rows={4} maxLength={160} value={account.profileDraft.bio} onChange={(e) => account.setProfileDraft((d) => ({ ...d, bio: e.target.value }))} /></label>
        <button type="submit" disabled={busy || account.profileBusy}>{busy || account.profileBusy ? 'Saving…' : 'Save profile'}</button>
      </form>
    </section>
    <section hidden={page!=="Security"} className="fv-settings-section">
      <h2>Security</h2>
      <p>Reset your password through the official Fameverse website.</p>
      <button type="button" onClick={sendReset} disabled={passwordBusy}>{passwordBusy ? 'Sending…' : 'Email me a password reset link'}</button>
    </section>
    {notice && <p role="status" className="fv-settings-notice">{notice}</p>}
      </div>
    </div>
  </div>
}
