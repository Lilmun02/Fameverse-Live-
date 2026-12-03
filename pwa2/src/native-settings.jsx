import React, { useEffect, useRef, useState } from 'react';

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
    <label>Live goal<input maxLength={60} disabled={busy} value={draft.goal} onChange={e=>setDraft({...draft,goal:e.target.value})}/></label>
    <button disabled={busy||!changed}>{busy?'Saving…':'Save preferences'}</button>
    {status&&<p role="status">{status}</p>}
  </form>;
}
function LivePreferences({ data }) {
  const [state,retry]=useSection(data.liveDraft);
  return <SectionResult state={state} retry={retry}>{initial=><LiveDraftEditor initial={initial} data={data}/>}</SectionResult>;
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
export function NativeSettings({ data, client, user, onBack }) {
  const [page,setPage]=useState('');
  const [query,setQuery]=useState('');
  const [policy,retry]=useSection(data.policy);
  const entries=[['account','Account & security'],['legal','Safety & legal'],...(policy.value==='accepted'?[['live','Live preferences']]:[])];
  return <>
    <button className="community-back" onClick={()=>page?setPage(''):onBack()}>‹ {page?'Settings':'Profile'}</button>
    <h1>{entries.find(([key])=>key===page)?.[1]||'Settings'}</h1>
    {page==='account'?<AccountSecurity client={client} user={user}/>:page==='legal'?<SafetyLegal data={data}/>:page==='live'?<LivePreferences data={data}/>:<>
      <label className="community-search">Search settings<input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search settings"/></label>
      <div className="native-settings-group">{entries.filter(([,label])=>label.toLowerCase().includes(query.trim().toLowerCase())).map(([key,label])=><button key={key} onClick={()=>setPage(key)}>{label}<span aria-hidden="true">›</span></button>)}</div>
      {policy.error&&<button className="community-refresh" onClick={retry}>Retry policy check</button>}
    </>}
  </>;
}
