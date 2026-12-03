import React, { useEffect, useMemo, useState } from 'react';
import { createCommunityData, filterCreators } from './community-data.mjs';
import './community.css';

const nav = [['home','Home'],['discover','Discover'],['live','Live'],['profile','Profile']];
const icons = {
  home: <path d="M3 10.8 12 3l9 7.8v9.7H15v-6H9v6H3z"/>,
  discover: <path d="m12 2 2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2z"/>,
  live: <><rect x="3" y="6" width="14" height="12" rx="3"/><path d="m17 10 4-2v8l-4-2z"/></>,
  profile: <><circle cx="12" cy="8" r="4"/><path d="M4 21c.8-4.2 3.5-6.3 8-6.3s7.2 2.1 8 6.3"/></>,
};
function NavIcon({ name }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">{icons[name]}</svg>;
}
function Avatar({ profile, large = false }) {
  const [failed, setFailed] = useState(false);
  return <span className={'community-avatar' + (large ? ' large' : '')}>
    {profile.avatar && !failed ? <img src={profile.avatar} alt="" onError={() => setFailed(true)}/> : profile.name.slice(0,1).toUpperCase()}
  </span>;
}
function DataPanel({ load, children }) {
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState({ loading: true });
  useEffect(() => {
    const controller = new AbortController();
    setState({ loading: true });
    load(controller.signal).then(data => {
      if (!controller.signal.aborted) setState({ data });
    }, () => {
      if (!controller.signal.aborted) setState({ error: true });
    });
    return () => controller.abort();
  }, [load, revision]);
  if (state.loading) return <p role="status" className="community-message">Loading…</p>;
  if (state.error) return <div className="community-message" role="alert">Could not load this section.<button onClick={() => setRevision(n => n+1)}>Retry</button></div>;
  return <><button className="community-refresh" onClick={() => setRevision(n => n+1)}>Refresh</button>{children(state.data)}</>;
}
function CreatorRow({ profile, onOpen }) {
  return <button type="button" className="creator-row" onClick={() => onOpen(profile)}>
    <Avatar key={profile.id + profile.avatar} profile={profile}/><span><strong>{profile.name}</strong>{profile.username && <small>@{profile.username}</small>}</span><span aria-hidden="true">›</span>
  </button>;
}
function RoomList({ rooms, onOpen }) {
  if (!rooms.length) return <p className="community-message">No creators are live right now.</p>;
  return <div className="community-list">{rooms.map(room => <article key={room.id} className="live-card">
    <span className="live-indicator">LIVE</span><h3>{room.title}</h3>
    <CreatorRow profile={room.host} onOpen={onOpen}/>
  </article>)}</div>;
}
function Discover({ data, onOpen }) {
  const [query, setQuery] = useState('');
  return <><h1>Discover</h1><p className="muted">Find Fameverse creators.</p>
    <label className="community-search">Search recommended creators<input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Name or username"/></label>
    <DataPanel load={data.creators}>{creators => {
      const visible = filterCreators(creators, query);
      return visible.length ? <div className="community-list">{visible.map(p => <CreatorRow key={p.id} profile={p} onOpen={onOpen}/>)}</div> : <p className="community-message">No matching creators.</p>;
    }}</DataPanel>
  </>;
}
function ProfileCard({ profile }) {
  if (!profile) return <p className="community-message">Profile unavailable.</p>;
  return <div className="profile-card"><Avatar profile={profile} large/><h2>{profile.name}</h2>{profile.username && <p className="muted">@{profile.username}</p>}{profile.bio && <p>{profile.bio}</p>}</div>;
}
function AccountSettings({ data, client }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function signOut() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await client.auth.signOut({ scope: 'local' });
      if (result.error) throw result.error;
    } catch { setError('Sign-out failed. Try again.'); }
    finally { setBusy(false); }
  }
  return <><h1>Settings</h1><h2>Safety & legal</h2>
    <DataPanel load={data.policy}>{status => <p className="community-message">{({
      accepted:'Current agreement accepted.', declined:'Current agreement declined. Feature access is restricted.',
      unsigned:'Current agreement needs a response in the native app.', unavailable:'Policy status unavailable.',
    })[status]}</p>}</DataPanel>
    <h2>Account & security</h2><button disabled={busy} onClick={signOut}>{busy ? 'Signing out…' : 'Sign out'}</button>
    {error && <p role="alert">{error}</p>}</>;
}
function Inbox({ data }) {
  return <><h1>Inbox</h1><h2>System notifications</h2><DataPanel load={data.notices}>{notices =>
    notices.length ? <div className="community-list">{notices.map(n => <article className="notice-card" key={n.id}><h3>{n.title}</h3><p>{n.summary}</p>{n.version_label && <small>{n.version_label}</small>}</article>)}</div> : <p className="community-message">No published system updates right now.</p>
  }</DataPanel></>;
}
export function CommunityApp({ client, user }) {
  const data = useMemo(() => createCommunityData(client, user.id), [client, user.id]);
  const loadOwnProfile = useMemo(() => signal => data.profile(user.id, signal), [data, user.id]);
  const [tab, setTab] = useState('home');
  const [selected, setSelected] = useState(null);
  const openCreator = profile => setSelected(profile);
  const navigate = page => { setSelected(null); setTab(page); };
  return <div className="community-app">
    <header className="community-header"><button className="community-brand" onClick={() => navigate('home')}><img src="/icon.svg" alt="" width="30" height="30"/>FAMEVERSE <span>LIVE</span></button><button className="community-inbox" onClick={() => navigate('inbox')}>Inbox</button></header>
    <main className="community-main">
      {selected ? <><button className="community-back" onClick={() => setSelected(null)}>‹ Back</button><ProfileCard key={selected.id} profile={selected}/></> :
        tab === 'home' ? <><h1>For You</h1><p className="muted">Explore who's live on Fameverse.</p><DataPanel load={data.rooms}>{rooms => <RoomList rooms={rooms} onOpen={openCreator}/>}</DataPanel><button className="community-link" onClick={() => navigate('discover')}>Discover creators</button></> :
        tab === 'discover' ? <Discover data={data} onOpen={openCreator}/> :
        tab === 'live' ? <><h1>Live</h1><p className="muted">Active livestreams</p><DataPanel load={data.rooms}>{rooms => <RoomList rooms={rooms} onOpen={openCreator}/>}</DataPanel><p className="community-message">Video playback and hosting are not enabled in this development build.</p></> :
        tab === 'profile' ? <><h1>Profile</h1><DataPanel load={loadOwnProfile}>{profile => <ProfileCard profile={profile}/>}</DataPanel><button className="community-link" onClick={() => navigate('settings')}>Settings</button><button className="community-link" onClick={() => navigate('inbox')}>Inbox</button></> :
        tab === 'settings' ? <><button className="community-back" onClick={() => navigate('profile')}>‹ Profile</button><AccountSettings data={data} client={client}/></> : <Inbox data={data}/>}
    </main>
    <nav className="community-nav" aria-label="Primary">{nav.map(([key,label]) => <button key={key} aria-current={tab === key && !selected ? 'page' : undefined} onClick={() => navigate(key)}><NavIcon name={key}/><small>{label}</small></button>)}</nav>
  </div>;
}
