import {useEffect,useState} from 'react'
import {supabase} from '../../services/supabase.js'

export default function SystemNotices({userId}){
  const [result,setResult]=useState(null),[retry,setRetry]=useState(0)
  useEffect(()=>{
    let active=true
    async function read(){
      try{
        const {data:auth,error:authError}=await supabase.auth.getSession()
        if(authError||!userId||auth.session?.user?.id!==userId)throw Error('session')
        const {data,error}=await supabase.from('app_update_notices').select('id,title,summary,version_label,published_at').eq('active',true).order('published_at',{ascending:false}).limit(25)
        if(error)throw error
        if(active)setResult({rows:data||[]})
      }catch{if(active)setResult({error:true})}
    }
    read();return ()=>{active=false}
  },[userId,retry])
  return <section className="fv-home-section"><h2>System notices</h2>{!result?<p>Loading notices…</p>:result.error?<p>Notices are unavailable. <button onClick={()=>{setResult(null);setRetry(v=>v+1)}}>Retry</button></p>:result.rows.length?result.rows.map(n=><article key={n.id}><h3>{n.title||'Fameverse update'}</h3><p>{n.summary}</p>{n.version_label&&<small>{n.version_label}</small>}</article>):<p>No published notices yet.</p>}</section>
}
