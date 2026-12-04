import { supabase } from './supabase.js'
import {readFollowPages} from '../features/follows/readPages.js'

export async function loadFollowNetwork(userId) {
  if (!userId) return { incoming: [], outgoing: [], profiles: [] }

  const edges=(peer,owner)=>readFollowPages(peer,after=>{
    const query=supabase.from('follows').select(peer+', created_at').eq(owner,userId).order(peer).limit(250)
    return after===null?query:query.gt(peer,after)
  })
  const [incoming,outgoing] = await Promise.all([
    edges('follower_id','following_id'),edges('following_id','follower_id'),
  ])

  const ids = [...new Set([
    ...(incoming || []).map((item) => item.follower_id),
    ...(outgoing || []).map((item) => item.following_id),
  ])]

  if (!ids.length) return { incoming: incoming || [], outgoing: outgoing || [], profiles: [] }

  const profiles=[]
  for(let i=0;i<ids.length;i+=60){
    const { data, error } = await supabase
    .from('profiles')
    .select('id, username, display_name, avatar_url')
    .in('id', ids.slice(i,i+60))
    if(error)throw error
    profiles.push(...(data||[]))
  }

  return {
    incoming: incoming || [],
    outgoing: outgoing || [],
    profiles: profiles || [],
  }
}

export async function followUser(userId, targetId) {
  const { error } = await supabase.from('follows').insert({ follower_id: userId, following_id: targetId })
  if (error && error.code !== '23505') throw error
}

export async function unfollowUser(userId, targetId) {
  const { error } = await supabase
    .from('follows')
    .delete()
    .eq('follower_id', userId)
    .eq('following_id', targetId)

  if (error) throw error
}
