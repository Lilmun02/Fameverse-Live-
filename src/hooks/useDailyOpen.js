import {useEffect} from 'react'
import {supabase} from '../services/supabase.js'

// A foreground open or return qualifies; simply leaving a tab running does not.
export function useDailyOpen(userId){
  useEffect(()=>{
    if(!userId)return
    let active=true,pending=false,last=''
    const visit=async()=>{
      const day=new Date().toISOString().slice(0,10)
      if(document.hidden||pending||day===last)return
      pending=true
      try{
        const {error}=await supabase.rpc('record_daily_open')
        if(active&&!error){last=day;window.dispatchEvent(new Event('fv-streak-updated'))}
      }finally{pending=false}
    }
    visit()
    document.addEventListener('visibilitychange',visit)
    window.addEventListener('pageshow',visit)
    window.addEventListener('online',visit)
    return ()=>{active=false;document.removeEventListener('visibilitychange',visit);window.removeEventListener('pageshow',visit);window.removeEventListener('online',visit)}
  },[userId])
}
