import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { auth } from './auth.js';
import './style.css';

function useSession() {
  const [state, setState] = useState({ status: auth ? 'loading' : 'unconfigured', session: null });
  useEffect(() => {
    if (!auth) return;
    let active = true;
    let version = 0;
    const timeout = setTimeout(() => {
      if (active && version === 0) setState({ status: 'unavailable', session: null });
    }, 10000);
    const { data: { subscription } } = auth.auth.onAuthStateChange((_event, session) => {
      version += 1;
      if (active) {
        clearTimeout(timeout);
        setState({ status: 'ready', session });
      }
    });
    const initialVersion = version;
    auth.auth.getSession().then(({ data, error }) => {
      if (!active || version !== initialVersion) return;
      clearTimeout(timeout);
      setState({ status: error ? 'unavailable' : 'ready', session: error ? null : data.session });
    }).catch(() => {
      if (active && version === initialVersion) {
        clearTimeout(timeout);
        setState({ status: 'unavailable', session: null });
      }
    });
    return () => { active = false; clearTimeout(timeout); subscription.unsubscribe(); };
  }, []);
  return state;
}

function SignIn() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      const result = await auth.auth.signInWithPassword({
        email: String(data.get('email')).trim(),
        password: String(data.get('password')),
      });
      if (result.error) setError('Sign-in failed. Check your details and try again.');
    } catch {
      setError('Sign-in unavailable. Try again.');
    } finally { setBusy(false); }
  }
  return (
    <form onSubmit={submit}>
      <label>Email<input name="email" type="email" autoComplete="email" required disabled={busy} /></label>
      <label>Password<input name="password" type="password" autoComplete="current-password" required disabled={busy} /></label>
      <button disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}

function SignedIn() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function signOut() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await auth.auth.signOut({ scope: 'local' });
      if (result.error) setError('Sign-out failed. Try again.');
    } catch { setError('Sign-out unavailable. Try again.'); }
    finally { setBusy(false); }
  }
  return <><p>Signed in to Fameverse.</p><button disabled={busy} onClick={signOut}>{busy ? 'Signing out…' : 'Sign out'}</button>{error && <p role="alert">{error}</p>}</>;
}

function App() {
  const { status, session } = useSession();
  return <main><img className="logo" src="/icon.svg" alt="Fameverse crown" width="96" height="96" />
    <h1>Fameverse Live</h1>
    <p className="muted">PWA 2.0 development</p>
    {status === 'loading' && <p role="status">Restoring session…</p>}
    {status === 'unconfigured' && <p role="status">Development configuration is required.</p>}
    {status === 'unavailable' && <><p role="alert">Could not verify the session.</p><button onClick={() => location.reload()}>Retry</button></>}
    {status === 'ready' && (session ? <SignedIn key={session.user.id} /> : <SignIn />)}
  </main>;
}
createRoot(document.getElementById('root')).render(<App />);
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('/sw.js').catch(() => {
    // Installation failure never blocks sign-in.
  });
}
