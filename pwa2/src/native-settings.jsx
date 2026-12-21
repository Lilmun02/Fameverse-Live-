import React, { useEffect, useRef, useState, useMemo } from 'react';
import {legalPages} from './settings-legal.js';
import {EditProfile} from './native-profile.jsx';
import './settings-wallet.css';
import WalletCard from './recovered/WalletCard.jsx';
import CoinStore from './recovered/CoinStore.jsx';
import {USWithdrawal} from './us-withdrawal.jsx';
import {payoutAction} from './us-payout-client.mjs';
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
function SettingsIdentity({data,user,onEdit}){
  const [profile,setProfile]=useState(null);
  useEffect(()=>{const controller=new AbortController();data.profile(user.id,controller.signal).then(value=>{if(!controller.signal.aborted&&value?.id===user.id)setProfile(value);},()=>{});return()=>controller.abort();},[data,user.id]);
  return profile&&<button type="button" onClick={onEdit} className="fv-settings-identity"><span className="community-avatar">{profile.avatar?<img src={profile.avatar} alt=""/>:profile.name.slice(0,1).toUpperCase()}</span><div><strong>{profile.name}</strong><small>{profile.username?'@'+profile.username:''}</small></div><span aria-hidden="true">✎</span></button>;
}


function ProfileEditor({data,user,close}){
  const load=useMemo(()=>async signal=>{
    const [profile,policy]=await Promise.all([data.profile(user.id,signal),data.policy(signal)]);
    if(profile?.id!==user.id)throw Error();
    return {profile,policy};
  },[data,user.id]);
  const [state,retry]=useSection(load);
  const request=useRef(null);
  const [error,setError]=useState(false);
  const [busy,setBusy]=useState(false);
  useEffect(()=>()=>request.current?.abort(),[]);
  async function save(fields){
    if(request.current)return;
    const c=new AbortController();
    request.current=c;setBusy(true);setError(false);
    try{
      await data.saveProfile(fields,c.signal);
      if(!c.signal.aborted)close();
    }catch{if(!c.signal.aborted)setError(true);}
    finally{request.current=null;if(!c.signal.aborted)setBusy(false);}
  }
  return <SectionResult state={state} retry={retry}>{({profile,policy})=>
    policy!=='accepted'?<p>Current policy acceptance is required to edit your profile.</p>:
    <>{error&&<p role="alert">Unable to save. Check the details and try again.</p>}
    <EditProfile profile={profile} busy={busy} onCancel={close} onSave={save}/></>
  }</SectionResult>;
}

function Permissions({live}){
  const [revision,refresh]=useState(0);
  const [status,setStatus]=useState({});
  useEffect(()=>{
    let active=true;
    const watches=[];
    for(const name of ['camera','microphone']){
      Promise.resolve().then(()=>navigator.permissions.query({name})).then(result=>{
        if(!active)return;
        const update=()=>setStatus(s=>({...s,[name]:result.state}));
        update();result.addEventListener('change',update);
        watches.push(()=>result.removeEventListener('change',update));
      }).catch(()=>{if(active)setStatus(s=>({...s,[name]:'Check browser settings'}));});
    }
    return ()=>{active=false;watches.forEach(stop=>stop());};
  },[revision]);
  return <section>
    <p>{live?'Check camera and microphone access before going live.':'Your browser controls access to your camera and microphone. You choose which photos to share in the photo picker.'}</p>
    {['camera','microphone'].map(k=><p className="community-message" key={k}>{k==='camera'?'Camera':'Microphone'} · {status[k]||'Checking…'}</p>)}
    <p>To change access, open site settings in your browser or app permissions in your phone settings. Return here and refresh.</p>
    <button onClick={()=>{setStatus({});refresh(n=>n+1);}}>Refresh permissions</button>
  </section>;
}

function useBalances(client,user){
  const load=useMemo(()=>async signal=>{
    const session=async()=>{
      const {data,error}=await client.auth.getSession();
      if(error||signal.aborted||data.session?.user?.id!==user.id||!data.session.access_token)throw Error();
      return data.session.access_token;
    };
    const token=await session();
    const [coins,earnings,payout]=await Promise.allSettled([
      client.from('beta_coin_wallets').select('balance').eq('user_id',user.id).maybeSingle().abortSignal(signal),
      client.rpc('get_creator_payout_summary').abortSignal(signal),
      payoutAction(client,user.id,{action:'status'},signal)
    ]);
    if(await session()!==token)throw Error();
    const balance=coins.value?.error?null:coins.value?.data?.balance;
    const summary=earnings.value?.error?null:earnings.value?.data;
    const cents=(Array.isArray(summary)?summary[0]:summary)?.withdrawable_cents;
    return {
      coins:Number.isSafeInteger(balance)?balance.toLocaleString('en-US')+' coins':null,
      earnings:Number.isSafeInteger(cents)?(cents/100).toLocaleString('en-US',{style:'currency',currency:'USD'}):null,
      pilot:payout.value?.enabled===true
    };
  },[client,user.id]);
  return useSection(load);
}

const rows=[
  ['coins','Wallet','Fame Coins · Coin Shop and recharge','CREATOR & WALLET','M15 5a8 8 0 1 0 0 14 M22 12a6 6 0 1 1-12 0 6 6 0 1 1 12 0'],
  ['earnings','Earnings','Withdrawable balance','CREATOR & WALLET','M20 7H4V5l14-3v5M4 7v13h16V7m0 5h-6v4h6'],
  ['edit','Edit profile','Name, username and bio','ACCOUNT','M4 20l5-1L21 7l-4-4L5 15zM14 6l4 4'],
  ['privacy','Privacy','Photo, camera and microphone access','ACCOUNT','M12 3 20 6v6c0 5-8 9-8 9s-8-4-8-9V6z'],
  ['notifications','Notifications','Optional system alerts','PREFERENCES','M5 17h14l-2-3V9a5 5 0 0 0-10 0v5z M10 20h4'],
  ['live','Live preferences','Camera and microphone permissions','PREFERENCES','M4 6h16M4 12h16M4 18h16M8 4v4M16 10v4M10 16v4'],
  ['legal','Safety & legal','Privacy Policy, terms and community rules','SAFETY & ACCOUNT','M12 3 20 6v6c0 5-8 9-8 9s-8-4-8-9V6z M9 11l2 2 4-4'],
  ['help','Help & support','Troubleshooting and beta feedback','SAFETY & ACCOUNT','M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M9 9a3 3 0 1 1 4 3l-1 2 M12 17h.1'],
  ['account','Sign out','Signed-in email and local sign-out','SAFETY & ACCOUNT','M10 4H4v16h6M9 12h12m-5-5 5 5-5 5']
];

export function NativeSettings(props){
  return <SettingsHome key={props.user.id} {...props}/>;
}
function SettingsHome({data,client,user,onBack}){
  const [page,setPage]=useState('');
  const [query,setQuery]=useState('');
  const [state,retry]=useBalances(client,user);
  const pilot=state.value?.pilot===true;
  const close=()=>setPage('');
  const needle=query.trim().toLowerCase();
  const visible=rows.filter(([key,label,detail,group])=>
    [label,detail,group,key==='earnings'&&pilot?'withdrawals bank':''].some(v=>v.toLowerCase().includes(needle)));
  const title=page==='shop'?'Coin Shop':page==='payout'?'Withdrawals':rows.find(r=>r[0]===page)?.[1]||'Settings';
  useEffect(()=>{window.scrollTo(0,0);},[page]);
  const money=key=>state.loading?'Loading…':state.value?.[key]??'Unavailable';
  return <div className="pw-settings">
    <button className="community-back" onClick={()=>page==='shop'?setPage('coins'):page==='payout'?(retry(),setPage('earnings')):page?close():onBack()}>‹ {page==='shop'?'Wallet':page==='payout'?'Earnings':page?'Settings':'Profile'}</button>
    <h1>{title}</h1>
    {page==='payout'&&pilot&&<USWithdrawal client={client} user={user}/>}
    {page==='account'&&<AccountSecurity client={client} user={user}/>}
    {page==='notifications'&&<NotificationSettings client={client} user={user}/>}
    {page==='edit'&&<ProfileEditor data={data} user={user} close={close}/>}
    {['privacy','live'].includes(page)&&<Permissions live={page==='live'}/>}
    {page==='legal'&&<>
      <SafetyLegal data={data}/>
      {Object.values(legalPages).map(item=><details key={item.title}>
        <summary>{item.eyebrow}</summary><p>{item.intro}</p>
        {item.sections.map(([name,body])=><div key={name}><h3>{name}</h3><p>{body}</p></div>)}
      </details>)}
    </>}
    {page==='help'&&<>
      <details><summary>My balance is unavailable</summary><p>Check your connection and refresh your balance before retrying a purchase.</p>
      <button onClick={()=>{retry();setPage('coins');}}>Check balance</button></details>
      <details><summary>Camera or microphone issues</summary><button onClick={()=>setPage('live')}>Check permissions</button></details>
      <details><summary>Beta feedback</summary><p>Copy this template into your beta feedback channel. Leave out passwords and banking details.</p>
      <textarea aria-label="Feedback template" rows={5} defaultValue={'Device and browser:\nSteps:\nExpected:\nWhat happened:'} onFocus={e=>e.target.select()}/></details>
    </>}
    {page==='shop'&&<CoinStore userId={user.id} onBack={()=>{setPage('coins');retry();}} backLabel="Wallet"/>}
    {page==='coins'&&<WalletCard userId={user.id} onRecharge={()=>setPage('shop')}/>}
    {page==='earnings'&&<section className="pw-detail">
      <p>{rows.find(r=>r[0]===page)[2]}</p><h2 role="status">{money(page)}</h2>

      {page==='earnings'&&pilot&&<button onClick={()=>setPage('payout')}>Withdrawals</button>}
      <button disabled={state.loading} onClick={retry}>Refresh balance</button>
    </section>}
    {!page&&<>
      <label className="fv-settings-search"><input type="search" aria-label="Search settings" placeholder="Search settings" value={query} onChange={e=>setQuery(e.target.value)}/></label>
      {!needle&&<SettingsIdentity data={data} user={user} onEdit={()=>setPage('edit')}/>}
      {!visible.length&&<p>No matching settings. <button onClick={()=>setQuery('')}>Clear search</button></p>}
      {[...new Set(visible.map(row=>row[3]))].map(group=>
        <section key={group} className="fv-settings-section"><h2>{group}</h2>
          <div className="native-settings-group">
            {visible.filter(row=>row[3]===group).map(([key,label,detail,,path])=>
              <button key={key} className={'pw-'+key} onClick={()=>setPage(key)}>
                <svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path}/></svg>
                <span className="fv-settings-row-text"><strong>{label}</strong>
                  {['coins','earnings'].includes(key)&&<b>{money(key)}</b>}
                  <small>{key==='earnings'&&pilot?'Withdrawable balance · Withdrawals':detail}</small>
                </span><span aria-hidden="true">›</span>
              </button>)}
          </div>
        </section>)}
    </>}
  </div>;
}
