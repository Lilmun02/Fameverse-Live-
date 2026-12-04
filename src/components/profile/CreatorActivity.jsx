import {useEffect,useState} from 'react'
import {supabase} from '../../services/supabase.js'

export default function CreatorActivity({mode}){
  const [result,setResult]=useState(null),[retry,setRetry]=useState(0)
  const gifts=mode==='gifts'
  useEffect(()=>{
    let active=true;setResult(null)
    const request=gifts?supabase.rpc('get_creator_gift_activity',{p_limit:50}):supabase.rpc('get_creator_live_history',{p_limit:20})
    Promise.resolve(request).then(({data,error})=>{if(active)setResult(error?{error:true}:{rows:data||[]})}).catch(()=>{if(active)setResult({error:true})})
    return ()=>{active=false}
  },[gifts,retry])
  const name=gifts?'Gift activity':'Live history'
  return <section className="settings-section" aria-label={name}><h3>{name}</h3>
    {!result?<p role="status">Loading…</p>:result.error?<p role="alert">Could not load {name.toLowerCase()}. <button onClick={()=>setRetry(n=>n+1)}>Retry</button></p>:!result.rows.length?<p>{gifts?'No gifts received yet.':'No Live sessions yet.'}</p>:<ul>
      {result.rows.map(row=><li key={gifts?row.gift_event_id:row.room_id}>{gifts?<><strong>{row.sender_display_name||'Fameverse user'}</strong> · {row.gift_id} × {row.quantity} · {row.coins_spent} coins</>:<><strong>{row.title||'Live session'}</strong> · {row.status} · {row.raw_taps} taps · {row.gift_count} gifts</>} <small>{new Date(gifts?row.created_at:row.started_at).toLocaleDateString()}</small></li>)}
    </ul>}{!gifts&&<small>Session history, not video recordings.</small>}</section>
}
