export default function AuthScreen({ authMode, setAuthMode, authForm, setAuthForm, authMessage, setAuthMessage, submitAuth, recovery }) {
  return (
    <div className="auth-shell">
      <div className="auth-brand"><span>FAMEVERSE</span> LIVE <b>BETA 0.2</b></div>
      <section className="auth-card">
        <div>
          <span className="eyebrow">ACCOUNT</span>
          <h1>{authMode === 'signup' ? 'Create your Fameverse account' : 'Welcome back'}</h1>
          <p>Sign in to your Fameverse beta account.</p>
        </div>
        <form className="auth-form" onSubmit={submitAuth}>
          {authMode === 'signup' && (
            <label>
              Display name
              <input
                value={authForm.displayName}
                onChange={(event) => setAuthForm({ ...authForm, displayName: event.target.value })}
                maxLength={40}
                placeholder="Your name"
              />
            </label>
          )}
          <label>
            Email
            <input
              type="email"
              autoComplete="email"
              value={authForm.email}
              onChange={(event) => setAuthForm({ ...authForm, email: event.target.value })}
              placeholder="you@example.com"
            />
          </label>
          <label>
            Password
            <input
              type="password"
              autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}
              value={authForm.password}
              onChange={(event) => setAuthForm({ ...authForm, password: event.target.value })}
              minLength={6}
              placeholder="6+ characters"
            />
          </label>
          {authMessage && <div className="auth-message">{authMessage}</div>}
          <button className="auth-primary" type="submit">{authMode === 'signup' ? 'Create account' : 'Sign in'}</button>
        </form>
        {authMode === 'signin' && recovery && <>
          <button className="auth-switch" type="button" disabled={recovery.busy} onClick={() => recovery.requestReset(authForm.email)}>{recovery.busy ? 'Sending reset email…' : 'Forgot password?'}</button>
          {recovery.message && <div className="auth-message" role="status">{recovery.message}</div>}
        </>}
        <button
          className="auth-switch"
          onClick={() => {
            setAuthMode(authMode === 'signup' ? 'signin' : 'signup')
            setAuthMessage('')
          }}
        >
          {authMode === 'signup' ? 'Already have an account? Sign in' : 'New to Fameverse? Create account'}
        </button>
      </section>
    </div>
  )
}
