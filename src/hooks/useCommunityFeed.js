import { useEffect, useState } from 'react'
import { supabase } from '../services/supabase.js'
import { LIVE_PRESENCE_STALE_MS } from '../services/live/livePresenceConfig.js'

export function useCommunityFeed(userId) {
  const [feed,setFeed]=useState({rooms:[],ready:false})
  useEffect(()=>{
    let active=true, fetching=false
    async function refresh(){
      if(!userId||fetching)return
      fetching=true
      try {
        const live=await supabase.rpc('get_active_live_rooms_v2',{p_exclude_user_id:userId,p_heartbeat_cutoff:new Date(Date.now()-LIVE_PRESENCE_STALE_MS).toISOString(),p_limit:100})
        if(active)setFeed({rooms:(live.data||[]).map(r=>({id:r.room_id,host_user_id:r.host_user_id,title:r.title,started_at:r.started_at,heartbeat_at:r.heartbeat_at,goal:r.goal,wishlist_gift_ids:r.wishlist_gift_ids,fameTaps:r.fame_taps,host:{id:r.host_user_id,displayName:r.host_display_name||r.host_username||'Fameverse creator',username:r.host_username,avatarUrl:r.host_avatar_url}})),ready:!live.error})
      }catch{if(active)setFeed({rooms:[],ready:false})}finally{fetching=false}
    }
    if(!userId){setFeed({rooms:[],ready:false});return}
    refresh()
    const timer=setInterval(refresh,15000)
    return ()=>{active=false;clearInterval(timer)}
  },[userId])
  return feed
}
