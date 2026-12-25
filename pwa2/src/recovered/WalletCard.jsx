import './wallet-card.css'
import {useEffect,useState} from 'react'
import {loadWalletOverview} from './walletOverview.js'
import {WalletHistory} from './WalletHistory.jsx'

const coins = n => n === null ? 'Unavailable' : n.toLocaleString('en-US')
const money = n => n === null ? 'Unavailable' : new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n/100)
export default function WalletCard({userId,onRecharge,client}) {
  const [result,setResult]=useState(null)
  const [refresh,setRefresh]=useState(0)
  useEffect(()=>{
    const controller=new AbortController()
    const active=()=>!controller.signal.aborted
    const load=async()=>{
      setResult(null)
      try {
        const value=await loadWalletOverview(userId,{signal:controller.signal,onProgress:value=>{if(active())setResult({userId,value})}})
        if(active())setResult({userId,value})
      } catch {if(active())setResult({userId,error:true})}
    }
    void load()
    return ()=>controller.abort()
  },[userId,refresh])
  const current=result?.userId===userId?result:null
  const wallet=current?.value
  const value=(key,format)=>wallet?format(wallet[key]):current?.error?'Unavailable':'Loading…'
  return <div className="fv-balance-card">
    <section className="fv-wallet-balance" aria-label="Coin balance">
      <span>Total coin balance</span>
      <strong data-testid="wallet-total">{value('total',coins)}</strong>
      <button type="button" className="fv-settings-primary" onClick={onRecharge}>Coin Shop · Recharge</button>
    </section>

    <div className="fv-settings-data-group">
      <div><span>Purchased coins</span><strong data-testid="wallet-purchased">{value('purchased',coins)}</strong></div>
      <div><span>Promotional coins</span><strong>{value('promo',coins)}</strong></div>
      {wallet?.purchased===null&&<div><span>Cash-backed coins</span><strong>{value('cash',coins)}</strong></div>}
      <div><span>Earnings</span><strong data-testid="wallet-earnings">{value('earnings',money)}</strong></div>
    </div>
    {wallet?.purchased===null&&<p className="fv-settings-note">Purchased coin balance is temporarily unavailable.</p>}
    <p className="fv-settings-note">Available creator earnings are not yet included in spendable coins.</p>
    {current?.error&&<p role="alert">Wallet information could not load.</p>}
    {client&&<WalletHistory client={client} userId={userId} refresh={refresh}/>}
    <button type="button" className="fv-settings-secondary" onClick={()=>setRefresh(n=>n+1)}>Refresh wallet</button>
  </div>
}
