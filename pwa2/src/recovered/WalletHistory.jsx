import React,{useEffect,useState} from 'react';
import {nonnegativeInteger} from './walletSummary.js';
import './wallet-card.css';

export async function readWalletHistory(client,userId,kind,signal){
  async function verify(){
    const {data,error}=await client.auth.getSession();
    if(error||signal.aborted||data?.session?.user?.id!==userId||!data.session.access_token)throw Error('Account changed');
    return data.session.access_token;
  }
  const token=await verify();
  const read=async query=>{
    const response=await query.abortSignal(signal);
    if(response.error||await verify()!==token||!Array.isArray(response.data))throw Error('History unavailable');
    return response.data;
  };
  if(kind==='money'){
    const [coins,payouts]=await Promise.allSettled([
      read(client.from('beta_coin_ledger').select('id,user_id,delta,event_type,created_at').eq('user_id',userId).order('created_at',{ascending:false}).limit(50)),
      read(client.from('creator_payout_requests').select('id,creator_user_id,amount_cents,status,requested_at').eq('creator_user_id',userId).order('requested_at',{ascending:false}).limit(50))
    ]);
    if(await verify()!==token)throw Error('Account changed');
    return {coins:coins.status==='fulfilled'?coins.value.filter(r=>r.user_id===userId):null,payouts:payouts.status==='fulfilled'?payouts.value.filter(r=>r.creator_user_id===userId):null};
  }
  const incoming=kind==='received',column=incoming?'recipient_user_id':'sender_user_id',other=incoming?'sender_user_id':'recipient_user_id';
  const rows=(await read(client.from('gift_events').select('id,sender_user_id,recipient_user_id,gift_id,quantity,coins_spent,created_at').eq(column,userId).order('created_at',{ascending:false}).limit(50))).filter(r=>r[column]===userId);
  const ids=[...new Set(rows.map(r=>r[other]))];
  let profiles=[];
  if(ids.length)try{profiles=await read(client.from('profiles').select('id,display_name,username,avatar_url').in('id',ids));}catch{}
  if(await verify()!==token)throw Error('Account changed');
  return {gifts:rows.map(row=>({...row,person:profiles.find(p=>p.id===row[other])}))};
}
const signedCoins=value=>{
  if(typeof value!=='number'&&(typeof value!=='string'||! /^-?\d+$/.test(value)))return '—';
  const n=Number(value);
  return Number.isSafeInteger(n)?n.toLocaleString():'—';
};
const date=value=>{if(!value)return '';const d=new Date(value);return Number.isFinite(d.getTime())?d.toLocaleDateString():'';};
const title=value=>String(value||'Transaction').replace(/[-_]/g,' ').replace(/^./,s=>s.toUpperCase());
const usd=value=>{const n=nonnegativeInteger(value);return n===null?'Unavailable':(n/100).toLocaleString('en-US',{style:'currency',currency:'USD'});};
export function WalletHistory({client,userId,refresh=0}){
  const [kind,setKind]=useState('received'),[state,setState]=useState(null),[revision,retry]=useState(0);
  useEffect(()=>{
    const c=new AbortController();setState(null);
    readWalletHistory(client,userId,kind,c.signal).then(data=>{if(!c.signal.aborted)setState({data,kind,userId});},()=>{if(!c.signal.aborted)setState({error:true,kind,userId});});
    return()=>c.abort();
  },[client,userId,kind,revision,refresh]);
  const current=state?.kind===kind&&state.userId===userId?state:null;
  const list=current?.data;
  return <section className="fv-wallet-history">
    <h2>Transaction history</h2>
    <div className="fv-wallet-history-tabs" aria-label="Transaction type"><button aria-pressed={kind!=='money'} onClick={()=>setKind('received')}>Gift history</button><button aria-pressed={kind==='money'} onClick={()=>setKind('money')}>Money history</button></div>
    {kind!=='money'&&<div className="fv-wallet-history-tabs" aria-label="Gift direction"><button aria-pressed={kind==='received'} onClick={()=>setKind('received')}>Received</button><button aria-pressed={kind==='sent'} onClick={()=>setKind('sent')}>Sent</button></div>}
    {!current?<p role="status">Loading history…</p>:current.error?<p role="alert">History unavailable. <button onClick={()=>retry(n=>n+1)}>Retry</button></p>:kind!=='money'?<>
      {!list.gifts.length?<p>No {kind} gifts.</p>:list.gifts.map(row=><article key={row.id}><div><strong>{kind==='received'?'From':'To'} {row.person?.display_name||row.person?.username||'Fameverse user'}</strong><small>{title(row.gift_id)} · {row.quantity} × · {date(row.created_at)}</small></div><b>{nonnegativeInteger(row.coins_spent)?.toLocaleString()??'—'} coins</b></article>)}
    </>:<>
      {(list.payouts===null||list.coins===null)&&<button type="button" onClick={()=>retry(n=>n+1)}>Retry money history</button>}
      <h3>Withdrawals</h3>{list.payouts===null?<p>Withdrawal history unavailable.</p>:!list.payouts.length?<p>No withdrawals.</p>:list.payouts.map(row=><article key={row.id}><div><strong>{title(row.status)}</strong><small>{date(row.requested_at)}</small></div><b>{usd(row.amount_cents)}</b></article>)}
      <h3>Coin transactions</h3>{list.coins===null?<p>Coin history unavailable.</p>:!list.coins.length?<p>No coin transactions.</p>:list.coins.map(row=><article key={row.id}><div><strong>{title(row.event_type)}</strong><small>{date(row.created_at)}</small></div><b>{signedCoins(row.delta)} coins</b></article>)}
    </>}
  </section>;
}
