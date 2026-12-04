import AlgorithmDiagnostics from './AlgorithmDiagnostics.jsx'
import {useState} from 'react'
import CreatorActivity from './CreatorActivity.jsx'

export default function CreatorStudio({ openProfileMode, setTab }) {
  const [activity,setActivity]=useState(null)
  return (
    <section className="panel full-panel account-panel creator-studio-page">
      <button className="account-back" onClick={() => openProfileMode('view')}>← Profile</button>
      <span className="eyebrow">CREATOR STUDIO · BETA</span>
      <h2>Creator Studio</h2>
      <p className="studio-intro">Your creator workspace stays inside Profile. Nothing here should throw you back into Live unless you choose to open the live setup.</p>

      <div className="studio-grid">
        <button onClick={() => setTab('live')}><span>●</span><strong>Open live setup</strong><small>Camera, microphone, gifts and live controls</small></button>
        <button aria-pressed={activity==='history'} onClick={()=>setActivity('history')}><span>↻</span><strong>Live history</strong><small>Your recent Live sessions</small></button>
        <button aria-pressed={activity==='gifts'} onClick={()=>setActivity('gifts')}><span>🎁</span><strong>Gift activity</strong><small>Gifts received in your rooms</small></button>
      </div>

      {activity&&<CreatorActivity key={activity} mode={activity}/>}
      <AlgorithmDiagnostics />

      <div className="settings-info-card">
        <b>Creator status</b>
        <p>Account and profile are real backend data. Remote broadcasting, creator earnings, payouts, analytics and moderation dashboards are still under construction.</p>
      </div>
    </section>
  )
}
