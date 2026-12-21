import {useEffect,useState} from 'react'
import { auth as supabase } from '../auth.js'

export default function ProfileStreak({userId}){
  const [snapshot,setSnapshot]=useState(null)
  useEffect(()=>{
    if(!userId)return
    let active=true,seq=0,timer
    const refresh=async()=>{
      clearTimeout(timer)
      timer=setTimeout(refresh,86400000-Date.now()%86400000+150)
      if(document.hidden)return
      const request=++seq
      const {data,error}=await supabase.rpc('get_profile_open_streak',{p_user_id:userId})
      if(active&&request===seq)setSnapshot({userId,row:error?null:data?.[0]})
    }
    refresh()
    document.addEventListener('visibilitychange',refresh)
    window.addEventListener('fv-streak-updated',refresh)
    return ()=>{active=false;clearTimeout(timer);document.removeEventListener('visibilitychange',refresh);window.removeEventListener('fv-streak-updated',refresh)}
  },[userId])
  const row=snapshot?.userId===userId?snapshot.row:null
  const format=n=>Number.isSafeInteger(Number(n))&&n!==null&&n!==undefined?(Number(n)===1?'1 day':Number(n)+' days'):'—'
  return <section className="fv-streak" aria-label="Daily streak">
    <svg className={'fv-spark stage-'+(row?.current_days>=30?3:row?.current_days>=7?2:row?.current_days?1:0)} viewBox="0 0 48 48" aria-hidden="true"><path d="M25 2 28 17 42 13 32 25 38 38 24 31 12 45 15 29 3 26 18 19Z"/><circle cx="24" cy="24" r="3"/></svg>
    <div><small>Current streak</small><strong>{row?format(row.current_days):'—'}</strong></div>
    <div><small>Best streak</small><strong>{row?format(row.best_days):'—'}</strong></div>
  </section>
}
