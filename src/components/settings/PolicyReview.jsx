import {useEffect,useState} from 'react'
import {supabase} from '../../services/supabase.js'
import {policyDocuments} from '../../config/nativePolicyDocuments.js'

const version='2026-10'
export default function PolicyReview({userId,onBack}){
  const [record,setRecord]=useState(null),[busy,setBusy]=useState(false),[agree,setAgree]=useState(false),[error,setError]=useState(''),[retry,setRetry]=useState(0)
  async function read(){
    const {data,error}=await supabase.rpc('get_my_fameverse_policy_status',{p_policy_version:version})
    if(error)throw error
    const row=data?.[0]
    if(row&&(row.user_id!==userId||row.policy_version!==version))throw Error('Policy account mismatch')
    return row||{decision:'not-started'}
  }
  useEffect(()=>{
    let active=true;setRecord(null);setError('');setAgree(false)
    read().then(row=>{if(active)setRecord(row)}).catch(()=>{if(active)setError('Could not verify policy status.')})
    return ()=>{active=false}
  },[userId,retry])
  async function save(decision){
    if(busy||!record||(decision==='accepted'&&(!agree||record.requires_support)))return
    setBusy(true);setError('')
    try{
      const {data:auth,error:authError}=await supabase.auth.getUser()
      if(authError||auth?.user?.id!==userId)throw Error('session')
      const {error}=await supabase.from('policy_acceptances').upsert({user_id:userId,policy_version:version,decision},{onConflict:'user_id,policy_version',ignoreDuplicates:decision==='unsigned'})
      if(error)throw error
      const verified=await read()
      if(verified.decision!==decision)throw Error('unconfirmed')
      setRecord(verified);setAgree(false)
    }catch{setRecord(null);setError('Decision not confirmed. Check your account status before retrying.')}finally{setBusy(false)}
  }
  return <section className="panel full-panel account-panel"><button className="account-back" onClick={onBack}>← Settings</button><h2>Fameverse policy</h2><p>Version {version}. Review the rules before choosing whether to agree.</p>
    {policyDocuments.map(doc=>{const [title,...body]=doc.split('\n\n');return <details key={title}><summary>{title}</summary>{body.map(p=><p key={p}>{p}</p>)}</details>})}
    {error&&<p role="alert">{error} <button onClick={()=>setRetry(n=>n+1)}>Check again</button></p>}
    {!record&&!error&&<p role="status">Checking your account…</p>}
    {record&&<p role="status">{record.decision==='not-started'?'No policy notice on this account yet.':'Account status: '+record.decision}</p>}
    {record?.decision==='not-started'?<><p>Starting your review begins the server’s 10-day notice period. It does not record agreement.</p><button disabled={busy} onClick={()=>save('unsigned')}>Start policy review</button></>:record?.requires_support?<p>The notice period has expired. Contact Fameverse support for review.</p>:record&&record.decision!=='accepted'&&<div className="settings-section">
      {record.notice_ends_at&&<p>Notice deadline: {new Date(record.notice_ends_at).toLocaleString()}</p>}
      <label><input type="checkbox" checked={agree} onChange={e=>setAgree(e.target.checked)}/> I have read and agree to these policies</label>
      <button disabled={busy||!agree} onClick={()=>save('accepted')}>Accept policy</button>
      {record.decision!=='declined'&&<><small>Declining restricts features such as Go Live.</small><button disabled={busy} onClick={()=>save('declined')}>Decline agreement</button></>}
    </div>}
  </section>
}
