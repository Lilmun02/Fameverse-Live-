import {useEffect,useRef,useState} from 'react'
import SettingsPage from './SettingsPage.jsx'
import {canRequestVerification,loadCreatorVerification,submitCreatorVerification} from '../../services/economy/creatorVerification.js'
const labels={unverified:'Not verified',pending:'Under review',verified:'Verified',needs_info:'More information needed',rejected:'Not approved',suspended:'Suspended'}
const number=n=>n.toLocaleString('en-US')
export default function CreatorVerification({userId,onBack,onFirstVerse}){
  const [progress,setProgress]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[retry,setRetry]=useState(0)
  const active=useRef(false),submitting=useRef(false)
  useEffect(()=>{
    let mounted=true;active.current=true
    setProgress(null);setError('')
    loadCreatorVerification(userId).then(p=>{if(mounted)setProgress(p)}).catch(()=>{if(mounted)setError('Verification could not load.')})
    return()=>{mounted=false;active.current=false}
  },[userId,retry])
  const submit=async()=>{
    if(submitting.current||!canRequestVerification(progress))return
    submitting.current=true;setBusy(true);setError('')
    try{
      const next=await submitCreatorVerification(userId)
      if(active.current)setProgress(next)
    }catch{if(active.current){setProgress(null);setError('Request not confirmed. Refresh your verification status before trying again.')}}
    finally{submitting.current=false;if(active.current)setBusy(false)}
  }
  return <SettingsPage title="Creator verification" onBack={onBack}>
    {!progress&&!error&&<p role="status" className="fv-settings-note">Loading verification…</p>}
    {error&&<p role="alert">{error}</p>}
    {progress&&<>
      <div className="fv-settings-action-card"><span className="fv-settings-note">Verification status</span><h3 data-testid="creator-verification-status">{labels[progress.status]}</h3>{progress.note&&<p>{progress.note}</p>}</div>
      {progress.status!=='verified'&&<>
        <div className="fv-settings-data-group">
          <div><span>First Verse</span><strong>{progress.firstVerse?'Earned':progress.firstVerseKnown?'Not earned':'Unavailable'}</strong></div>
          <div><span>Followers</span><strong>{number(progress.followers)} / {number(progress.followerRequirement)}</strong></div>
          <div><span>Eligible Fame Coins received</span><strong>{number(progress.coins)} / {number(progress.coinRequirement)}</strong></div>
        </div>
        {!progress.firstVerse&&<button type="button" className="fv-settings-secondary" onClick={onFirstVerse}>View First Verse</button>}
        {!progress.requestReady&&['unverified','needs_info','rejected'].includes(progress.status)&&<p className="fv-settings-note">Verification requests are currently unavailable.</p>}
        {['unverified','needs_info','rejected'].includes(progress.status)&&<button type="button" className="fv-settings-primary" disabled={busy||!canRequestVerification(progress)} onClick={submit}>{busy?'Submitting…':'Request verification'}</button>}
      </>}
    </>}
    <button type="button" className="fv-settings-secondary" disabled={busy} onClick={()=>setRetry(n=>n+1)}>Refresh verification</button>
  </SettingsPage>
}
