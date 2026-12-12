import { useEffect, useState } from 'react'
import { supabase } from '../../services/supabase.js'

const titles={giftEarnings:'Gift earnings',giftPurchases:'Gift purchase history',giftTransactions:'Gift transaction history'}
const integer=value=>{
  if(typeof value!=='number'&&(typeof value!=='string'||!(/^-?\d+$/.test(value))))return null
  const n=Number(value)
  return Number.isSafeInteger(n)?n:null
}
const money=(c,currency='USD')=>{
  const amount=integer(c)
  if(amount===null||typeof currency!=='string'||!(/^[a-z]{3}$/i.test(currency)))return 'Unavailable'
  try{return new Intl.NumberFormat('en-US',{style:'currency',currency:currency.toUpperCase()}).format(amount/100)}catch{return 'Unavailable'}
}
const date=value=>value?new Date(value).toLocaleString():''
const coins=value=>integer(value)?.toLocaleString('en-US')??'Unavailable'
export default function WalletHistory({userId,type,onBack}){
  const [direction,setDirection]=useState('received')
  const [result,setResult]=useState(null)
  const [retry,setRetry]=useState(0)
  const requestKey=JSON.stringify([userId,type,direction,retry])
  const changeDirection=next=>{if(next!==direction){setResult(null);setDirection(next)}}
  useEffect(()=>{
    let active=true
    const load=async()=>{
      const {data:auth,error:authError}=await supabase.auth.getUser()
      if(authError||auth?.user?.id!==userId)throw Error('Account changed')
      let query
      if(type==='giftEarnings')query=supabase.from('creator_earnings_ledger').select('id,creator_user_id,amount_cents,state,source_type,available_at,created_at').eq('creator_user_id',userId)
      else if(type==='giftPurchases')query=supabase.from('coin_recharge_orders').select('id,user_id,amount_cents,currency,coins,status,environment,created_at').eq('user_id',userId)
      else query=supabase.from('gift_events').select('id,sender_user_id,recipient_user_id,gift_id,quantity,coins_spent,created_at').eq(direction==='received'?'recipient_user_id':'sender_user_id',userId)
      const {data,error}=await query.order('created_at',{ascending:false}).limit(50)
      if(error)throw error
      if(!Array.isArray(data))throw Error('History response invalid')
      const scopeField=type==='giftEarnings'?'creator_user_id':type==='giftPurchases'?'user_id':direction==='received'?'recipient_user_id':'sender_user_id'
      if(data.some(row=>!row||row[scopeField]!==userId))throw Error('History response account mismatch')
      const rows=data
      let names={}
      if(type==='giftTransactions'&&rows.length){
        const ids=[...new Set(rows.map(row=>direction==='received'?row.sender_user_id:row.recipient_user_id).filter(Boolean))]
        if(ids.length){
          const profiles=await supabase.from('profiles').select('id,username,display_name').in('id',ids)
          if(!profiles.error)names=Object.fromEntries((profiles.data||[]).map(p=>[p.id,p.display_name||p.username]))
        }
      }
      const {data:verified,error:verifyError}=await supabase.auth.getUser()
      if(verifyError||verified?.user?.id!==userId)throw Error('Account changed')
      if(active)setResult({rows,names,key:requestKey})
    }
    load().catch(()=>{if(active)setResult({error:true,key:requestKey})})
    return()=>{active=false}
  },[userId,type,direction,retry])
  const current=result?.key===requestKey?result:null
  return <section className="panel full-panel account-panel">
    <button type="button" className="account-back" onClick={onBack}>← Settings</button>
    <h2>{titles[type]}</h2>
    {type==='giftTransactions'&&<div className="settings-list" aria-label="Gift direction">
      <button type="button" className="settings-row" aria-pressed={direction==='received'} onClick={()=>changeDirection('received')}>Gift received</button>
      <button type="button" className="settings-row" aria-pressed={direction==='sent'} onClick={()=>changeDirection('sent')}>Gifted to</button>
    </div>}
    <p>Most recent 50 records. {type==='giftEarnings'?'Ledger entries are not a withdrawable balance.':''}</p>
    {!current?<p role="status">Loading history…</p>:current.error?<p role="alert">History could not load. <button type="button" onClick={()=>setRetry(n=>n+1)}>Retry</button></p>:!current.rows.length?<p>No records yet.</p>:<div className="settings-section">
      {current.rows.map(row=><article className="settings-info-card" key={row.id}>
        {type==='giftEarnings'?<><b>{money(row.amount_cents)}</b><p>{row.source_type} · {row.state}</p></>:type==='giftPurchases'?<><b>{coins(row.coins)} Fame Coins · {money(row.amount_cents,row.currency)}</b><p>{row.status} · {row.environment}</p></>:<><b>{row.gift_id} × {row.quantity}</b><p>{direction==='received'?'From':'To'}: {current.names[direction==='received'?row.sender_user_id:row.recipient_user_id]||'Name unavailable'}</p><p>{coins(row.coins_spent)} coins</p></>}
        <small>{date(row.created_at)}</small>
      </article>)}
    </div>}
  </section>
}
