import React, { useEffect, useRef, useState, useMemo } from 'react';
import {createAlertPreferences} from './alert-preferences.mjs';

function useSection(load) {
  const [revision,setRevision]=useState(0);
  const [state,setState]=useState({loading:true});
  useEffect(()=>{
    const controller=new AbortController();
    setState({loading:true});
    load(controller.signal).then(value=>{
      if(!controller.signal.aborted)setState({value});
    },()=>{
      if(!controller.signal.aborted)setState({error:true});
    });
    return ()=>controller.abort();
  },[load,revision]);
  return [state,()=>setRevision(n=>n+1)];
}
function SectionResult({ state, retry, children }) {
  if(state.loading)return <p role="status">Loading…</p>;
  if(state.error)return <div className="community-message" role="alert">Unable to load this section.<button onClick={retry}>Retry</button></div>;
  return children(state.value);
}
function LiveDraftEditor({ initial, data }) {
  const [draft,setDraft]=useState(initial);
  const [saved,setSaved]=useState(initial);
  const [status,setStatus]=useState('');
  const [busy,setBusy]=useState(false);
  const inFlight=useRef(null);
  useEffect(()=>()=>inFlight.current?.abort(),[]);
  async function save(event) {
    event.preventDefault();
    if(inFlight.current)return;
    const controller=new AbortController();
    inFlight.current=controller;setBusy(true);setStatus('');
    try {
      const verified=await data.saveLiveDraft(draft,controller.signal);
      if(!controller.signal.aborted){setDraft(verified);setSaved(verified);setStatus('Live preferences saved.');}
    } catch {
      if(!controller.signal.aborted)setStatus('Save could not be verified. Reopen this page before retrying.');
    } finally {
      if(!controller.signal.aborted){inFlight.current=null;setBusy(false);}
    }
  }
  const changed=draft.title!==saved.title||draft.goal!==saved.goal;
  return <form className="native-edit" onSubmit={save}>
    <label>Live title<input maxLength={80} disabled={busy} value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})}/></label>
    <label>Live goal · Optional<input maxLength={60} disabled={busy} value={draft.goal} onChange={e=>setDraft({...draft,goal:e.target.value})}/></label>
    <button disabled={busy||!changed}>{busy?'Saving…':'Save live draft'}</button>
    {status&&<p role="status">{status}</p>}
  </form>;
}
function LivePreferences({ data }) {
  const [state,retry]=useSection(data.liveDraft);
  return <><p className="fv-settings-description">Save the title and goal for your next Live setup. If Live setup is in use, your current changes are kept.</p><SectionResult state={state} retry={retry}>{initial=><LiveDraftEditor initial={initial} data={data}/>}</SectionResult></>;
}
function SafetyLegal({ data }) {
  const [state,retry]=useSection(data.policy);
  const labels={accepted:'Current agreement accepted.',declined:'Current agreement declined. Feature access is restricted.',unsigned:'Current agreement requires a response.',unavailable:'Policy status unavailable.'};
  return <SectionResult state={state} retry={retry}>{status=><p className="community-message">{labels[status]||labels.unavailable}</p>}</SectionResult>;
}
function AccountSecurity({ client,user }) {
  const [busy,setBusy]=useState(false);
  const [confirm,setConfirm]=useState(false);
  const [error,setError]=useState('');
  const lock=useRef(false);
  async function signOut(){
    if(lock.current)return;
    lock.current=true;setBusy(true);setError('');
    try {
      const session=await client.auth.getSession();
      if(session.error||session.data?.session?.user?.id!==user.id)throw Error('Account changed');
      const result=await client.auth.signOut({scope:'local'});
      if(result.error)throw result.error;
    }catch{setError('Sign-out failed. Try again.');}
    finally{lock.current=false;setBusy(false);}
  }
  return <><h2>Email address</h2><p className="community-message">{user.email||'Unavailable'}</p>
    {confirm?<div className="native-edit"><p>Sign out of this device?</p><button disabled={busy} onClick={signOut}>{busy?'Signing out…':'Confirm sign out'}</button><button disabled={busy} className="community-link" onClick={()=>setConfirm(false)}>Cancel</button></div>:<button onClick={()=>setConfirm(true)}>Sign out</button>}
    {error&&<p role="alert">{error}</p>}</>;
}
function NotificationSettings({client,user}){
  const repository=useMemo(()=>createAlertPreferences(client,user.id),[client,user.id]);
  const [state,retry]=useSection(repository.load);
  const [value,setValue]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const pending=useRef(null);
  useEffect(()=>{setValue(typeof state.value==='boolean'?state.value:null);},[state]);
  useEffect(()=>()=>pending.current?.abort(),[]);
  async function toggle(){
    if(value===null||pending.current)return;
    const controller=new AbortController();pending.current=controller;setBusy(true);setError('');
    try{const saved=await repository.save(!value,controller.signal);if(!controller.signal.aborted)setValue(saved);}
    catch{if(!controller.signal.aborted)setError('Could not save your system alert preference. Try again.');}
    finally{if(!controller.signal.aborted){pending.current=null;setBusy(false);}}
  }
  return <section><h2>Optional system alerts</h2><p className="fv-settings-description">Your alert preference is saved to your Fameverse account. Device notifications are not available yet.</p><p className="fv-settings-description">Mandatory policy notices are separate from optional alerts.</p>
    {state.loading?<p role="status">Loading…</p>:state.error?<div className="community-message" role="alert">System alert preferences are currently unavailable.<button onClick={retry}>Try again</button></div>:value!==null&&<><p>{value?'Signed up':'Not signed up'}</p><button disabled={busy} onClick={toggle}>{busy?'Saving…':value?'Opt out of system alerts':'Sign up for system alerts'}</button></>}
    {error&&<p role="alert">{error}</p>}
  </section>;
}
function SettingsIdentity({data,user}){
  const [profile,setProfile]=useState(null);
  useEffect(()=>{const controller=new AbortController();data.profile(user.id,controller.signal).then(value=>{if(!controller.signal.aborted&&value?.id===user.id)setProfile(value);},()=>{});return()=>controller.abort();},[data,user.id]);
  return profile&&<div className="fv-settings-identity"><span className="community-avatar">{profile.avatar?<img src={profile.avatar} alt=""/>:profile.name.slice(0,1).toUpperCase()}</span><div><strong>{profile.name}</strong><small>{profile.username?'@'+profile.username:''}</small></div></div>;
}
const settingsRows=[
  {key:'account',label:'Account & security',description:'Signed-in email and sign out',icon:'lock',section:'ACCOUNT'},
  {key:'notifications',label:'Notifications',description:'Optional system alerts',icon:'bell',section:'PREFERENCES'},
  {key:'live',label:'Live preferences',description:'Title and goal for your next Live',icon:'tune',section:'PREFERENCES'},
  {key:'legal',label:'Safety & legal',description:'Terms, privacy, community and creator rules',icon:'shield',section:'SAFETY & ACCOUNT'}
];
function SettingsIcon({name}){
  return <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{name==='lock'?<><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></>:name==='bell'?<><path d="M5 17h14l-2-3V9a5 5 0 0 0-10 0v5z"/><path d="M10 20h4"/></>:name==='shield'?<path d="M12 3 20 6v6c0 5-8 9-8 9s-8-4-8-9V6z"/>:<><path d="M4 6h16M4 12h16M4 18h16"/><circle cx="8" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="10" cy="18" r="2"/></>}</svg>;
}
export function NativeSettings({ data, client, user, onBack }) {
  const [page,setPage]=useState('');
  const [query,setQuery]=useState('');
  const [policy,retry]=useSection(data.policy);
  const entries=settingsRows.filter(row=>row.key!=='live'||policy.value==='accepted');
  const needle=query.trim().toLowerCase();
  return <>
    <button className="community-back" onClick={()=>page?setPage(''):onBack()}>‹ {page?'Settings':'Profile'}</button>
    <h1>{entries.find(row=>row.key===page)?.label||'Settings'}</h1>
    {page==='account'?<AccountSecurity client={client} user={user}/>:page==='legal'?<SafetyLegal data={data}/>:page==='live'?<LivePreferences data={data}/>:page==='notifications'?<NotificationSettings client={client} user={user}/>:<>
      <label className="fv-settings-search"><input aria-label="Search settings" type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search settings"/></label>
      <SettingsIdentity data={data} user={user}/>
      {['ACCOUNT','PREFERENCES','SAFETY & ACCOUNT'].map(section=>{
        const rows=entries.filter(row=>row.section===section&&[row.label,row.description,section].some(value=>value.toLowerCase().includes(needle)));
        return rows.length>0&&<section key={section} className="fv-settings-section"><h2>{section}</h2><div className="native-settings-group">{rows.map(row=><button key={row.key} onClick={()=>setPage(row.key)}><SettingsIcon name={row.icon}/><span className="fv-settings-row-text"><strong>{row.label}</strong><small>{row.description}</small></span><span aria-hidden="true">›</span></button>)}</div></section>;
      })}
      {policy.error&&<button className="community-refresh" onClick={retry}>Retry policy check</button>}
    </>}
  </>;
}
