import {useEffect,useState} from 'react'
import {loadWalletOverview} from '../../services/economy/walletOverview.js'

const coins = n => n === null ? 'Unavailable' : n.toLocaleString('en-US')
const money = n => n === null ? 'Unavailable' : new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n/100)
export default function WalletOverview({userId,onBack,onNavigate}) {
  const [result,setResult]=useState(null)
  const [refresh,setRefresh]=useState(0)
  useEffect(()=>{
    let active=true
    const load=async()=>{
      setResult(null)
      try {
        const value=await loadWalletOverview(userId)
        if(active)setResult({userId,value})
      } catch {if(active)setResult({userId,error:true})}
    }
    void load()
    return ()=>{active=false}
  },[userId,refresh])
  const current=result?.userId===userId?result:null
  const wallet=current?.value
  return <section className="panel full-panel account-panel settings-home">
    <header><button type="button" className="account-back" onClick={onBack}>← Settings</button><h2>Wallet</h2></header>
    <div className="settings-section">
      <div className="settings-info-card">
        <b>Total coin balance</b>
        <h2 data-testid="wallet-total">{wallet?coins(wallet.total):current?.error?'Unavailable':'Loading…'}</h2>
        <button type="button" className="settings-row" onClick={()=>onNavigate('coinStore')}><span><b>Recharge</b><small>Buy Fame Coins</small></span><i>›</i></button>
      </div>
      <div className="settings-info-card">
        <b>Purchased coins</b>
        <h2 data-testid="wallet-purchased">{wallet?coins(wallet.purchased):current?.error?'Unavailable':'Loading…'}</h2>
        {wallet?.purchased===null&&<p>Previous funding sources cannot yet be separated reliably.</p>}
      </div>
      <div className="settings-info-card">
        <b>Earnings</b>
        <h2 data-testid="wallet-earnings">{wallet?money(wallet.earnings):current?.error?'Unavailable':'Loading…'}</h2>
        <p>Available creator earnings. Not included in your spendable coins.</p>
      </div>
      {current?.error&&<p role="alert">Wallet information could not load.</p>}
      <button type="button" className="account-back" onClick={()=>setRefresh(n=>n+1)}>Refresh wallet</button>
    </div>
    <div className="settings-section">
      {[[ 'giftEarnings','Gift earnings' ],[ 'giftPurchases','Gift purchase history' ],[ 'giftTransactions','Gift transaction history' ]].map(([type,label])=><button type="button" key={type} className="settings-row" onClick={()=>onNavigate(type)}><span><b>{label}</b></span><i>›</i></button>)}
    </div>
  </section>
}
