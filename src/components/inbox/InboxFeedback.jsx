import {useEffect,useState} from 'react'
import {supabase} from '../../services/supabase.js'
export default function InboxFeedback({userId,support}){
 const [rows,setRows]=useState(null),[error,setError]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[revision,setRevision]=useState(0),[notice,setNotice]=useState('')
 const screen=support?'support_feedback':'app_feedback'
 useEffect(()=>{
   let active=true
   async function load(){
     const {data:auth,error:authError}=await supabase.auth.getUser()
     if(authError||auth?.user?.id!==userId)throw Error('Account changed')
     let q=supabase.from('beta_feedback').select('id,category,message,created_at,current_screen').eq('user_id',userId)
     if(support)q=q.eq('current_screen',screen)
     else q=q.neq('current_screen','support_feedback')
     const {data,error}=await q.order('created_at',{ascending:false}).limit(50)
     if(error)throw error
     if(active){setRows(data||[]);setError('')}
   }
   load().catch(()=>{if(active)setError('Feedback history could not load.')})
   return()=>{active=false}
 },[userId,support,screen,revision])
 async function submit(e){
   e.preventDefault()
   if(busy||message.trim().length<3)return
   setBusy(true);setNotice('')
   try{
     const {data:auth,error:authError}=await supabase.auth.getUser()
     if(authError||auth?.user?.id!==userId)throw Error('Account changed')
     const {error}=await supabase.from('beta_feedback').insert({user_id:userId,category:support?'other':'bug',message:message.trim(),current_screen:screen,app_version:'beta-0.2',live_active:false,device_info:{}})
     if(error)throw error
     setMessage('');setNotice('Feedback submitted.');setRevision(n=>n+1)
   }catch{setNotice('Submission was not confirmed. Please check history before retrying.')}
   finally{setBusy(false)}
 }
 return <section className="settings-section"><h2>{support?'Support feedback':'App feedback'}</h2>
  <form onSubmit={submit} className="settings-info-card"><label>{support?'How can we help?':'What happened?'}<textarea value={message} onChange={e=>setMessage(e.target.value)} minLength={3} maxLength={2000} required rows={4}/></label>
   <button type="submit" className="account-back" disabled={busy||message.trim().length<3}>{busy?'Sending…':'Send feedback'}</button>{notice&&<p role="status">{notice}</p>}</form>
  <h3>Your submissions</h3><p>Private history of your requests. Replies are not available in this version.</p>
  {error?<p role="alert">{error} <button type="button" onClick={()=>setRevision(n=>n+1)}>Retry</button></p>:rows===null?<p>Loading…</p>:!rows.length?<p>No submissions yet.</p>:rows.map(row=><article className="settings-info-card" key={row.id}><p>{row.message}</p><small>{new Date(row.created_at).toLocaleString()}</small></article>)}
 </section>
}
