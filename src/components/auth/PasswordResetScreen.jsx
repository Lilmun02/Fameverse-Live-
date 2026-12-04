import { useState } from 'react'

export default function PasswordResetScreen({ recovery, session, onDone }) {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const submit = async (event) => {
    event.preventDefault()
    if (await recovery.completeReset(session, password, confirm)) onDone?.('Password updated.')
  }
  return (
    <div className="auth-shell">
      <section className="auth-card" aria-label="Set a new password">
        <h1>Set a new password</h1>
        {!recovery.authorized && <p className="auth-message" role="status">Checking your reset link…</p>}
        <form className="auth-form" onSubmit={submit}>
          <label>New password<input type="password" autoComplete="new-password" minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} /></label>
          <label>Confirm new password<input type="password" autoComplete="new-password" minLength={6} value={confirm} onChange={(e) => setConfirm(e.target.value)} /></label>
          {recovery.message && <div className="auth-message" role="alert">{recovery.message}</div>}
          <button className="auth-primary" type="submit" disabled={recovery.busy || !recovery.authorized}>{recovery.busy ? 'Updating…' : 'Update password'}</button>
        </form>
        <button className="auth-switch" type="button" onClick={recovery.cancel}>Cancel</button>
      </section>
    </div>
  )
}
