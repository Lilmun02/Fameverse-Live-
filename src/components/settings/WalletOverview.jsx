import OwnerPilot from './OwnerPilot.jsx'
import SettingsPage from './SettingsPage.jsx'
import {useEffect,useState} from 'react'
import {loadWalletOverview} from '../../services/economy/walletOverview.js'

const coins = n => n === null ? 'Unavailable' : n.toLocaleString('en-US')
const money = n => n === null ? 'Unavailable' : new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n/100)
export default function WalletOverview({userId,onBack,onNavigate,isOwner}) {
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
  const value=(key,format)=>wallet?format(wallet[key]):current?.error?'Unavailable':'Loading…'
  return <SettingsPage title="Wallet" onBack={onBack} className="fv-wallet-page">
    <section className="fv-wallet-balance" aria-label="Coin balance">
      <span>Total coin balance</span>
      <strong data-testid="wallet-total">{value('total',coins)}</strong>
      <button type="button" className="fv-settings-primary" onClick={()=>onNavigate('coinStore')}>Recharge</button>
    </section>
    {isOwner && <OwnerPilot key={userId} userId={userId}/>}
    <div className="fv-settings-data-group">
      <div><span>Purchased coins</span><strong data-testid="wallet-purchased">{value('purchased',coins)}</strong></div>
      <div><span>Earnings</span><strong data-testid="wallet-earnings">{value('earnings',money)}</strong></div>
    </div>
    {wallet?.purchased===null&&<p className="fv-settings-note">Purchased coin balance is temporarily unavailable.</p>}
    <p className="fv-settings-note">Available creator earnings are not yet included in spendable coins.</p>
    {current?.error&&<p role="alert">Wallet information could not load.</p>}
    <button type="button" className="fv-settings-secondary" onClick={()=>setRefresh(n=>n+1)}>Refresh wallet</button>
  </SettingsPage>
}
