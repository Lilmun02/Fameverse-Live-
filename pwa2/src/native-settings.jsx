import React, { useEffect, useRef, useState, useMemo } from 'react';
import PolicyReview from './policy-review.jsx';
import './settings-wallet.css';
import WalletCard from './recovered/WalletCard.jsx';
import CoinStore from './recovered/CoinStore.jsx';
import {USWithdrawal} from './us-withdrawal.jsx';
import {OwnerWithdrawal} from './owner-withdrawal.jsx';
import {nonnegativeInteger} from './recovered/walletSummary.js';
import {payoutAction} from './us-payout-client.mjs';
import {createAlertPreferences} from './alert-preferences.mjs';
import {boundedSettingsRead,boundedSettingsRequest} from './settings-read.mjs';

function useSection(load) {
  const [revision,setRevision]=useState(0);
  const [state,setState]=useState({loading:true});
  useEffect(()=>{
    const controller=new AbortController();
    setState({loading:true});
    boundedSettingsRead(load,controller.signal).then(value=>{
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
    try{const saved=await boundedSettingsRequest(signal=>repository.save(!value,signal),controller.signal);if(!controller.signal.aborted)setValue(saved);}
    catch{if(!controller.signal.aborted){setValue(null);setError('Your alert preference could not be confirmed. Checking the saved setting.');retry();}}
    finally{if(!controller.signal.aborted){pending.current=null;setBusy(false);}}
  }
  return <section><h2>Optional system alerts</h2><p className="fv-settings-description">Your alert preference is saved to your Fameverse account. Device notifications are not available yet.</p><p className="fv-settings-description">Mandatory policy notices are separate from optional alerts.</p>
    {state.loading?<p role="status">Loading…</p>:state.error?<div className="community-message" role="alert">System alert preferences are currently unavailable.<button onClick={retry}>Try again</button></div>:value!==null&&<><p>{value?'Signed up':'Not signed up'}</p><button disabled={busy} onClick={toggle}>{busy?'Saving…':value?'Opt out of system alerts':'Sign up for system alerts'}</button></>}
    {error&&<p role="alert">{error}</p>}
  </section>;
}
function SettingsIdentity({data,user}){
  const [profile,setProfile]=useState(null);
  useEffect(()=>{const controller=new AbortController();boundedSettingsRead(signal=>data.profile(user.id,signal),controller.signal).then(value=>{if(!controller.signal.aborted&&value?.id===user.id)setProfile(value);},()=>{});return()=>controller.abort();},[data,user.id]);
  return profile&&<div className="fv-settings-identity"><span className="community-avatar">{profile.avatar?<img src={profile.avatar} alt=""/>:profile.name.slice(0,1).toUpperCase()}</span><div><strong>{profile.name}</strong><small>{profile.username?'@'+profile.username:''}</small></div></div>;
}


function Permissions(){
  const [revision,refresh]=useState(0);
  const [status,setStatus]=useState({});
  useEffect(()=>{
    let active=true;
    const controller=new AbortController();
    const watches=[];
    for(const name of ['camera','microphone']){
      boundedSettingsRead(()=>navigator.permissions.query({name}),controller.signal).then(result=>{
        if(!active)return;
        const update=()=>setStatus(s=>({...s,[name]:result.state}));
        update();result.addEventListener('change',update);
        watches.push(()=>result.removeEventListener('change',update));
      }).catch(()=>{if(active)setStatus(s=>({...s,[name]:'Check browser settings'}));});
    }
    return ()=>{active=false;controller.abort();watches.forEach(stop=>stop());};
  },[revision]);
  return <section>
    <p>Your browser controls access to your camera and microphone. You choose which photos to share in the photo picker.</p>
    {['camera','microphone'].map(k=><p className="community-message" key={k}>{k==='camera'?'Camera':'Microphone'} · {status[k]||'Checking…'}</p>)}
    <p>To change access, open site settings in your browser or app permissions in your phone settings. Return here and refresh.</p>
    <button onClick={()=>{setStatus({});refresh(n=>n+1);}}>Refresh permissions</button>
  </section>;
}

function useBalances(client,user){
  const loaders=useMemo(()=>{
    async function read(signal,query){
      const session=async()=>{
        const {data,error}=await client.auth.getSession();
        if(error||signal.aborted||data?.session?.user?.id!==user.id||!data.session.access_token)throw Error('Account changed');
        return data.session.access_token;
      };
      const token=await session();
      const response=await query();
      if(await session()!==token||response.error)throw Error('Balance unavailable');
      return response.data;
    }
    const format=value=>{const n=nonnegativeInteger(value);return n===null?null:(n/100).toLocaleString('en-US',{style:'currency',currency:'USD'});};
    return {
      coins:async signal=>{
        const coinRow=await read(signal,()=>client.from('beta_coin_wallets').select('user_id,balance').eq('user_id',user.id).maybeSingle().abortSignal(signal));
        const balance=coinRow?.user_id===user.id?nonnegativeInteger(coinRow.balance):null;
        return Number.isSafeInteger(balance)?balance.toLocaleString('en-US')+' coins':null;
      },
      earnings:async signal=>{
        const summary=await read(signal,()=>client.rpc('get_creator_payout_summary').abortSignal(signal));
        const row=Array.isArray(summary)?summary[0]:summary;
        const cents=nonnegativeInteger(row?.withdrawable_cents);
        return {earnings:Number.isSafeInteger(cents)?format(cents):null,
          reserved:format(row?.reserved_cents),pending:format(row?.pending_cents),paid:format(row?.paid_cents)};
      },
      pilot:async signal=>(await payoutAction(client,user.id,{action:'status'},signal)).enabled===true
    };
  },[client,user.id]);
  const [coins,retryCoins]=useSection(loaders.coins);
  const [earnings,retryEarnings]=useSection(loaders.earnings);
  const [pilot,retryPilot]=useSection(loaders.pilot);
  return [{coins,earnings,pilot:pilot.value===true},()=>{retryCoins();retryEarnings();retryPilot();}];
}

const rows=[
  ['coins','Wallet','Fame Coins · Coin Shop and recharge','CREATOR & WALLET','M15 5a8 8 0 1 0 0 14 M22 12a6 6 0 1 1-12 0 6 6 0 1 1 12 0'],
  ['shop','Coin Shop','Buy Fame Coins','CREATOR & WALLET','M3 6h18l-2 12H5z M8 6V4m8 2V4'],
  ['earnings','Earnings','Withdrawable balance','CREATOR & WALLET','M20 7H4V5l14-3v5M4 7v13h16V7m0 5h-6v4h6'],
  ['privacy','Privacy','Photo, camera and microphone access','ACCOUNT','M12 3 20 6v6c0 5-8 9-8 9s-8-4-8-9V6z'],
  ['notifications','Notifications','Optional system alerts','PREFERENCES','M5 17h14l-2-3V9a5 5 0 0 0-10 0v5z M10 20h4'],
  ['legal','Safety & legal','Privacy Policy, terms and community rules','SAFETY & ACCOUNT','M12 3 20 6v6c0 5-8 9-8 9s-8-4-8-9V6z M9 11l2 2 4-4'],
  ['help','Help & support','Troubleshooting','SAFETY & ACCOUNT','M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M9 9a3 3 0 1 1 4 3l-1 2 M12 17h.1'],
  ['account','Account & security','Signed-in email and local sign-out','SAFETY & ACCOUNT','M10 4H4v16h6M9 12h12m-5-5 5 5-5 5']
];

export function NativeSettings(props){
  return <SettingsHome key={props.user.id} {...props}/>;
}
function SettingsHome({data,client,user,onBack,initialPage=''}){
  const [page,setPage]=useState(()=>rows.some(row=>row[0]===initialPage)||initialPage==='payout'?initialPage:'');
  const [query,setQuery]=useState('');
  const [shopOrigin,setShopOrigin]=useState('');
  const [legalOrigin,setLegalOrigin]=useState('');
  const [state,retry]=useBalances(client,user);
  const pilot=state.pilot;
  const close=()=>{if(page==='coins'||page==='earnings')retry();setPage('');};
  function openShop(origin){setShopOrigin(origin);setPage('shop');}
  function leaveShop(){retry();setPage(shopOrigin);}
  function leaveLegal(){setPage(legalOrigin);setLegalOrigin('');}
  // Recovered search aliases from the Settings revamp, not new destinations.
  const aliases={coins:'gift history money history transactions sent received',account:'sign out log out logout email',privacy:'permissions mic',earnings:'withdrawals payout bank'};
  const normalize=text=>text.toLowerCase().replace(/[-\s]+/g,' ').trim();
  const needle=normalize(query);
  const visible=rows.filter(([key,label,detail,group])=>
    [label,detail,group,aliases[key]||''].some(v=>normalize(v).includes(needle)));
  const title=page==='shop'?'Coin Shop':page==='payout'?'Withdrawals':rows.find(r=>r[0]===page)?.[1]||'Settings';
  useEffect(()=>{window.scrollTo(0,0);},[page]);
  const money=key=>{const section=state[key];return section.loading?'Loading…':(key==='coins'?section.value:section.value?.earnings)??'Unavailable';};
  return <div className="pw-settings">
    {page!=='shop'&&page!=='legal'&&<button className="community-back" onClick={()=>page==='payout'?(retry(),setPage('earnings')):page?close():onBack()}>‹ {page==='payout'?'Earnings':page?'Settings':'Profile'}</button>}
    {page!=='legal'&&<h1>{title}</h1>}
    {page==='payout'&&<USWithdrawal client={client} user={user}/>}
    {page==='payout'&&<OwnerWithdrawal client={client} user={user}/>}
    {page==='account'&&<AccountSecurity client={client} user={user}/>}
    {page==='notifications'&&<NotificationSettings client={client} user={user}/>}
    {page==='privacy'&&<Permissions/>}
    {page==='legal'&&<PolicyReview userId={user.id} onBack={leaveLegal} backLabel={legalOrigin==='shop'?'Back to Coin Shop':'Back to Settings'} onDecisionVerified={retry}/>}
    {page==='help'&&<>
      <details><summary>My balance is unavailable</summary><p>Check your connection and refresh your balance before retrying a purchase.</p>
      <button onClick={()=>{retry();setPage('coins');}}>Check balance</button></details>
      <details><summary>Camera or microphone issues</summary><button onClick={()=>setPage('privacy')}>Check permissions</button></details>

    </>}
    {page==='shop'&&<CoinStore userId={user.id} onBack={leaveShop} backLabel={shopOrigin==='coins'?'Wallet':'Settings'} onReviewPolicy={()=>{setLegalOrigin('shop');setPage('legal');}}/>}
    {page==='coins'&&<WalletCard client={client} userId={user.id} onRecharge={()=>openShop('coins')}/>}
    {page==='earnings'&&<><section className="pw-detail">
      <p>{rows.find(r=>r[0]===page)[2]}</p><h2 role="status">{money(page)}</h2>

      {state.earnings.value?.reserved&&<p>Reserved for existing withdrawals: <strong>{state.earnings.value.reserved}</strong></p>}
      {state.earnings.value?.pending&&<p>Pending earnings: <strong>{state.earnings.value.pending}</strong></p>}
      {state.earnings.value?.paid&&<p>Paid withdrawals: <strong>{state.earnings.value.paid}</strong></p>}
      <button onClick={()=>setPage('payout')}>Withdrawals</button>
      <button disabled={state.earnings.loading} onClick={retry}>Refresh balance</button>
    </section><OwnerWithdrawal client={client} user={user}/></>}
    {!page&&<>
      <label className="fv-settings-search"><input type="search" aria-label="Search settings" placeholder="Search settings" value={query} onChange={e=>setQuery(e.target.value)}/></label>
      {!needle&&<SettingsIdentity data={data} user={user}/>}
      {!visible.length&&<p>No matching settings. <button onClick={()=>setQuery('')}>Clear search</button></p>}
      {[...new Set(visible.map(row=>row[3]))].map(group=>
        <section key={group} className="fv-settings-section"><h2>{group}</h2>
          <div className="native-settings-group">
            {visible.filter(row=>row[3]===group).map(([key,label,detail,,path])=>
              <button key={key} className={'pw-'+key} onClick={()=>key==='shop'?openShop(''):setPage(key)}>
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
