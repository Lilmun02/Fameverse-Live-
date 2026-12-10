import {useEffect,useState} from 'react'
import {supabase} from '../../services/supabase.js'

export default function AccountVerification({userId,onBack}){
 const [record,setRecord]=useState(null),[retry,setRetry]=useState(0),[error,setError]=useState('')
 useEffect(()=>{
   let active=true
   async function load(){
     const {data:auth,error:authError}=await supabase.auth.getUser()
     if(authError||auth?.user?.id!==userId)throw Error('Account changed')
     const {data,error}=await supabase.rpc('get_my_fameverse_identity')
     if(error||!Array.isArray(data)||data.length!==1||data[0].user_id!==userId)throw Error('Identity not confirmed')
     const row=data[0]
     if(active){setRecord({name:row.display_name,username:row.username,email:auth.user.email,emailVerified:Boolean(auth.user.email_confirmed_at)});setError('')}
   }
   load().catch(()=>{if(active){setRecord(null);setError('Account details could not be verified.')}})
   return()=>{active=false}
 },[userId,retry])
 return <section className="panel full-panel account-panel">
   <button className="account-back" onClick={onBack}>← Settings</button>
   <h2>Account verification</h2>
   <p>Private account information. Email confirmation is separate from creator verification and bank verification.</p>
   {error?<p role="alert">{error} <button type="button" onClick={()=>setRetry(n=>n+1)}>Retry</button></p>:!record?<p role="status">Checking account…</p>:<div className="settings-list">
     <div><span>Display name</span><strong>{record.name||'Not provided'}</strong></div>
     <div><span>Username</span><strong>{record.username||'Not provided'}</strong></div>
     <div><span>Date of birth</span><strong>Not verified by this service</strong></div>
     <div><span>Email</span><strong>{record.email||'Not provided'}</strong></div>
     <div><span>Email confirmation</span><strong>{record.emailVerified?'Confirmed':'Not confirmed'}</strong></div>
   </div>}
   <p>A display name or username is not proof of legal identity. Date-of-birth verification requires a separate private verification process.</p>
 </section>
}
