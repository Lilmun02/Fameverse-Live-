import React, { useEffect, useState, useRef } from 'react';
import ProfileStreak from './recovered/ProfileStreak.jsx';
import {ProfileMedia} from './recovered/ProfileMedia.jsx';

function Avatar({ profile }) {
  const [failed,setFailed]=useState(false);
  return <span className="native-avatar">{profile.avatar&&!failed?<img src={profile.avatar} alt="" onError={()=>setFailed(true)}/>:profile.name.slice(0,1).toUpperCase()}</span>;
}
function AppreciationMark(){
  const id=React.useId();
  return <svg className="fv-recognition-mark" viewBox="0 0 40 40" role="img" aria-label="Appreciation Badge"><defs><radialGradient id={id}><stop stopColor="#9828d8"/><stop offset="1" stopColor="#38066b"/></radialGradient></defs><circle cx="20" cy="20" r="18" fill={'url(#'+id+')'} stroke="#ffdc70" strokeWidth="3"/><path d="M20 29 10 19 Q5 9 15 11 Q19 11 20 15 Q24 8 30 13 Q36 19 20 29Z" fill="none" stroke="#ffdc70" strokeWidth="2.8"/><path d="m30 7 2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" fill="#fff0a0"/></svg>;
}
function ProfileIcon({ inbox }) {
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">{inbox?<><rect x="3" y="5" width="18" height="14" rx="3"/><path d="m3 7 9 6 9-6"/></>:<><circle cx="12" cy="12" r="3"/><path d="M10 2h4l.8 3 2 .8 2.8-1.4 2 3.5-2 2.2v2.8l2 2.2-2 3.5-2.8-1.4-2 .8-.8 3h-4l-.8-3-2-.8-2.8 1.4-2-3.5 2-2.2v-2.8l-2-2.2 2-3.5 2.8 1.4 2-.8z"/></>}</svg>;
}
export function EditProfile({ profile, busy, onCancel, onSave }) {
  const [fields,setFields]=useState({display_name:profile.name,username:profile.username,bio:profile.bio});
  return <form className="native-edit" onSubmit={e=>{e.preventDefault();onSave(fields);}}>
    <h2>Edit profile</h2>
    <label>Display name<input required maxLength={40} value={fields.display_name} onChange={e=>setFields({...fields,display_name:e.target.value})}/></label>
    <label>Username<input maxLength={24} minLength={fields.username?3:undefined} pattern="[A-Za-z0-9_]*" autoCapitalize="none" value={fields.username} onChange={e=>setFields({...fields,username:e.target.value})}/></label>
    <label>Bio<textarea maxLength={160} rows={4} value={fields.bio} onChange={e=>setFields({...fields,bio:e.target.value})}/></label>
    <button disabled={busy}>{busy?'Saving…':'Save profile'}</button><button type="button" disabled={busy} className="community-link" onClick={onCancel}>Cancel</button>
  </form>;
}
export function NativeProfile({ data, id, own, onInbox, onSettings }) {
  const [state,setState]=useState({loading:true});
  const [revision,setRevision]=useState(0);
  const [recognition,setRecognition]=useState(null);
  useEffect(()=>{const controller=new AbortController();setRecognition(null);data.profileRecognition(id,controller.signal).then(value=>{if(!controller.signal.aborted)setRecognition(value);},()=>{});return()=>controller.abort();},[data,id,revision]);
  const photoInput=useRef(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const operation=useRef(null);
  useEffect(()=>()=>operation.current?.abort(),[]);
  useEffect(()=>{
    const controller=new AbortController();
    setState({loading:true});
    Promise.allSettled([data.profile(id,controller.signal),data.connections(id,controller.signal),data.policy(controller.signal),data.relationship(id,controller.signal)]).then(([p,s,a,f])=>{
      if(controller.signal.aborted)return;
      if(p.status!=='fulfilled'||!p.value||p.value.id!==id){setState({error:true});return;}
      setState({profile:p.value,stats:s.status==='fulfilled'?s.value:null,accepted:a.status==='fulfilled'&&a.value==='accepted',following:f.status==='fulfilled'?f.value:null});
    });
    return ()=>controller.abort();
  },[data,id,revision]);
  async function act(fields) {
    if(operation.current||!state.accepted||(!own&&state.following===null))return;
    const controller=new AbortController();operation.current=controller;setBusy(true);setError('');
    try{
      if(own){
        const profile=await data.saveAvatar(fields,controller.signal);
        if(!controller.signal.aborted){setState(s=>({...s,profile}));}
      }else{
        await data.toggleFollow(id,!state.following,controller.signal);
        if(!controller.signal.aborted)setRevision(n=>n+1);
      }
    }catch{if(!controller.signal.aborted)setError(own?'Profile photo could not be saved. Try again.':'Connection could not be updated. Refresh and retry.');}
    finally{if(!controller.signal.aborted){operation.current=null;setBusy(false);}}
  }
  const p=state.profile;
  return <>
    <header className="native-profile-heading"><div><small>FAMEVERSE</small><h1>Profile</h1></div>{own&&<div className="native-profile-actions"><button aria-label="Inbox" onClick={onInbox}><ProfileIcon inbox/></button><button aria-label="Settings" onClick={onSettings}><ProfileIcon/></button></div>}</header>
    {state.loading?<p role="status">Loading profile…</p>:state.error?<div role="alert" className="community-message">Profile unavailable.<button onClick={()=>setRevision(n=>n+1)}>Retry</button></div>:<>
      <div className={'native-hero'+(own?'':' public')+(recognition?.owner?' owner':'')}><div className="native-banner">{own&&<small>{recognition?.owner?'OWNER PREMIUM PROFILE':'YOUR FAMEVERSE'}</small>}</div><Avatar key={p.id+String(p.avatar)} profile={p}/>{own&&<><input hidden ref={photoInput} type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void act(file);}}/><button className="fv-edit-pfp" aria-label="Edit PFP" disabled={busy} onClick={()=>state.accepted?photoInput.current?.click():onSettings('legal')}>✎</button></>}</div>
      <div className="native-identity"><div className="fv-profile-name"><h2>{p.name}</h2>{recognition?.appreciation&&<AppreciationMark/>}{recognition?.owner?<span className="fv-owner-mark" aria-label="Owner">♛</span>:recognition?.verified?<span className="fv-verified-mark" aria-label="Verified">✓</span>:null}</div><p className="muted">{p.username?'@'+p.username:''}</p>{recognition?.pioneer&&<span className="fv-pioneer">✦ VERSE PIONEER</span>}{recognition?.owner&&<p className="fv-owner-label">FAMEVERSE OWNER • PREMIUM</p>}<p>{['admin - owner','admin-owner'].includes(p.bio.trim().toLowerCase())?'':p.bio||(own?'Add a bio and tell Fameverse who you are.':'')}</p></div>
      {own&&<div className="fv-profile-tools"><button type="button" disabled={busy} onClick={()=>state.accepted?photoInput.current?.click():onSettings('legal')}>{busy?'Saving photo…':'Edit PFP'}</button><button type="button" onClick={()=>onSettings('coins')}>Wallet</button><button type="button" onClick={()=>onSettings('shop')}>Coin Shop</button></div>}
      {own&&!state.accepted&&<button type="button" className="community-link" onClick={()=>onSettings('legal')}>Review policy to unlock profile editing</button>}
      <div className="native-stats">{[['followers','Followers'],['following','Following']].map(([key,label])=><div key={key}><strong>{state.stats?.[key]??'—'}</strong><small>{label}</small></div>)}</div>
      {state.stats===null&&<button className="community-refresh" onClick={()=>setRevision(n=>n+1)}>Retry social counts</button>}
      <ProfileStreak userId={id}/>
      <ProfileMedia key={id} data={data} id={id} own={own} accepted={state.accepted}/>
      {!own&&state.accepted&&state.following!==null&&<button className={'native-primary'+(state.following?' following':'')} disabled={busy} onClick={()=>act()}>{busy?'Updating…':state.following?'Following':'Follow'}</button>}
      {error&&<p role="alert">{error}</p>}
    </>}
  </>;
}
