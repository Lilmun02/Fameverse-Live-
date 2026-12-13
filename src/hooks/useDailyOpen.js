import {useEffect} from 'react'
import {supabase} from '../services/supabase.js'

// Only a foreground open/return qualifies. Retry a failed qualifying visit,
// but never invent a visit on a later UTC day or count a hidden tab.
export function useDailyOpen(userId){
  useEffect(()=>{
    if(!userId)return
    let active=true,pending=false,last='',queued=false,timer
    const utcDay=()=>new Date().toISOString().slice(0,10)
    const visit=async()=>{
      clearTimeout(timer)
      const day=utcDay()
      if(!active||document.hidden||day===last)return
      if(pending){queued=true;return}
      pending=true
      let failed=false
      try{
        const {data:auth,error:authError}=await supabase.auth.getUser()
        if(!active||document.hidden||utcDay()!==day)return
        if(authError||auth?.user?.id!==userId){failed=true;return}
        const {error}=await supabase.rpc('record_daily_open')
        if(active&&!error){last=day;window.dispatchEvent(new Event('fv-streak-updated'))}
        else failed=true
      }catch{failed=true}
      finally{
        pending=false
        if(active&&queued){queued=false;void visit()}
        else if(active&&failed&&!document.hidden&&utcDay()===day){
          timer=setTimeout(()=>{if(utcDay()===day&&!document.hidden)void visit()},15000)
        }
      }
    }
    void visit()
    document.addEventListener('visibilitychange',visit)
    window.addEventListener('pageshow',visit)
    window.addEventListener('online',visit)
    window.addEventListener('focus',visit)
    return ()=>{active=false;clearTimeout(timer);document.removeEventListener('visibilitychange',visit);window.removeEventListener('pageshow',visit);window.removeEventListener('online',visit);window.removeEventListener('focus',visit)}
  },[userId])
}
