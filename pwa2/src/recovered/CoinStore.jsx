import './coin-store.css';
import {auth as supabase} from '../auth.js';
import { useCallback, useEffect, useRef, useState } from 'react'
import { loadSettingsBalance, requireSettingsAccount } from './settingsBalance.js'
import { createStripeCheckout, formatPackPrice, loadStripeStoreConfig } from './coinStore.js'

// Native parity: FameCoinStoreScreen ("Buy Fame Coins"), Stripe Checkout path.
export default function CoinStore({ userId, onBack, backLabel='Back to Settings', onReviewPolicy }) {
  const [policy,setPolicy]=useState(null);
  const [balance, setBalance] = useState(null)
  const [store, setStore] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [busyPack, setBusyPack] = useState('')
  const [notice, setNotice] = useState('')
  const awaitingReturn = useRef(false)
  const balanceRef = useRef(null)
  const generation=useRef(0)
  const mounted=useRef(false)
  const checkoutBusy=useRef(false)

  const load = useCallback(async () => {
    const seq=++generation.current
    const active=()=>mounted.current&&generation.current===seq
    setLoadError('');setBalance(null);setStore(null);setPolicy(null);balanceRef.current=null
    // Independent reads: a slow earnings/balance or policy call cannot hold up the catalog.
    await Promise.allSettled([
      (async()=>{try {await requireSettingsAccount(userId);const result=await supabase.rpc('get_my_fameverse_policy_status',{p_policy_version:'2026-10'});await requireSettingsAccount(userId);if(active())setPolicy(!result.error&&result.data?.[0]?.user_id===userId&&result.data[0].policy_version==='2026-10'&&result.data[0].decision==='accepted');}catch{if(active())setPolicy(false);}})(),
      (async()=>{try {
        const value=await loadSettingsBalance(userId)
        if(active()){balanceRef.current=value;setBalance(value)}
      }catch{if(active())setLoadError('Coin balance could not load.')}})(),
      (async()=>{try {
        await requireSettingsAccount(userId)
        const config=await loadStripeStoreConfig()
        await requireSettingsAccount(userId)
        if(active())setStore(config)
      }catch{if(active())setStore({packs:[],enabled:false,failed:true})}})()
    ])
  },[userId])

  useEffect(()=>{
    mounted.current=true
    void load()
    return ()=>{mounted.current=false;generation.current++;awaitingReturn.current=false;checkoutBusy.current=false}
  },[load])

  useEffect(()=>{
    const onVisible=async()=>{
      if(document.visibilityState!=='visible'||!awaitingReturn.current)return
      awaitingReturn.current=false
      const seq=++generation.current
      const before=balanceRef.current
      try{
        const next=await loadSettingsBalance(userId)
        if(!mounted.current||generation.current!==seq)return
        balanceRef.current=next;setBalance(next)
        setNotice(before!==null&&next>before
          ? `Your coin balance is now ${next.toLocaleString()}. Check purchase history for payment status.`
          : 'Check purchase history for your payment status, or refresh your coin balance.')
      }catch{if(mounted.current&&generation.current===seq)setNotice('Your balance could not refresh. Try again in a moment.')}
      finally{if(mounted.current){checkoutBusy.current=false;setBusyPack('')}}
    }
    document.addEventListener('visibilitychange',onVisible)
    return()=>document.removeEventListener('visibilitychange',onVisible)
  },[userId])

  async function buy(pack){
    if(checkoutBusy.current||!mounted.current)return
    if(policy!==true){setNotice('Review the current Fameverse agreement before purchasing.');return;}
    if(!store?.enabled||!store.packs.some(p=>p.id===pack.id)){setNotice('Recharge is currently unavailable.');return}
    checkoutBusy.current=true;setBusyPack(pack.id);setNotice('')
    const tab=window.open('','_blank')
    if(tab)tab.opener=null
    try{
      await requireSettingsAccount(userId)
      if(!mounted.current)throw Error('Checkout closed')
      const policyResult=await supabase.rpc('get_my_fameverse_policy_status',{p_policy_version:'2026-10'});
      if(policyResult.error||policyResult.data?.[0]?.user_id!==userId||policyResult.data[0].policy_version!=='2026-10'||policyResult.data[0].decision!=='accepted')throw Error('Agreement required');
      const url=await createStripeCheckout(pack.id)
      await requireSettingsAccount(userId)
      if(!mounted.current)throw Error('Checkout closed')
      const target=new URL(url)
      if(target.protocol!=='https:'||target.hostname!=='checkout.stripe.com'||target.username||target.password||target.port)throw Error('Invalid checkout link')
      awaitingReturn.current=true
      setNotice('Complete your payment in the checkout tab. Coins are added after payment confirmation.')
      if(tab)tab.location.href=target.href
      else window.location.assign(target.href)
    }catch{
      tab?.close();awaitingReturn.current=false;checkoutBusy.current=false
      if(mounted.current){setBusyPack('');setNotice('Checkout could not open. Check your purchase history before trying again.')}
    }
  }

  return (
    <section className="fv-legal-screen fv-coin-store">
      <header className="fv-legal-bar"><button type="button" onClick={onBack} aria-label={backLabel}>‹</button><h2>Buy Fame Coins</h2><button type="button" className="fv-coin-refresh" disabled={Boolean(busyPack)} onClick={() => { setNotice(''); void load() }} aria-label="Refresh store">↻</button></header>
      <div className="fv-coin-hero">
        <span>Your Fame Coins</span>
        <strong data-testid="coin-store-balance">{balance === null ? (loadError?'Unavailable':'…') : balance.toLocaleString()}</strong>
        <div><em>SECURE STORE</em><small>Verified checkout</small></div>
      </div>
      {loadError && <p className="fv-coin-notice" role="alert">{loadError}</p>}
      {notice && <p className="fv-coin-notice" role="status">{notice}</p>}
      <div className="fv-coin-head"><b>Choose a coin pack</b>{store && !store.failed && store.environment !== 'live' && <i>Test checkout</i>}</div>
      <p className="fv-coin-copy">Pay securely with Stripe. Coins are added to your balance after payment is confirmed.</p>
      {!store && <p className="fv-coin-copy" role="status">Loading coin packs…</p>}
      {store?.failed && <p className="fv-coin-notice">Coin packs could not load. Please refresh.</p>}
      {store && !store.failed && !store.enabled && <p className="fv-coin-notice">Recharge is currently unavailable.</p>}
      {policy===false&&<button type="button" onClick={onReviewPolicy}>Review Fameverse policy</button>}
      <div className="fv-coin-packs">
        {store?.packs.map((pack) => (
          <div className="fv-coin-pack" key={pack.id}>
            <span className="fv-coin-gem" aria-hidden="true">F</span>
            <span className="fv-coin-pack-copy"><b>{pack.coins.toLocaleString()}</b><small>Fame Coins · {formatPackPrice(pack)}</small></span>
            <button type="button" disabled={Boolean(busyPack) || !store.enabled || policy!==true} onClick={() => buy(pack)}>{busyPack === pack.id ? 'Opening…' : 'Buy'}</button>
          </div>
        ))}
      </div>
      <p className="fv-coin-legal">Fame Coins are used to send gifts on Fameverse.</p>
    </section>
  )
}
