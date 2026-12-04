import { supabase } from '../supabase.js'

const PROFILE_FIELDS = 'id, username, display_name, bio, avatar_url, created_at'

function mapProfile(profile, followerCounts) {
  return {
    id: profile.id,
    username: profile.username || null,
    displayName: profile.display_name || profile.username || 'Fameverse creator',
    bio: profile.bio || '',
    avatarUrl: profile.avatar_url || null,
    createdAt: profile.created_at || null,
    followerCount: followerCounts.get(profile.id) ?? null,
  }
}

export async function listRecommendedCreators() {
  const profiles = []
  for (let start=0;;start+=250) {
    const {data,error}=await supabase.from('profiles').select(PROFILE_FIELDS).order('id').range(start,start+249)
    if(error) return {creators:[],error}
    profiles.push(...data)
    if(data.length<250) break
  }

  const followerCounts = new Map()
  // Only request aggregate counts, not other users' follow graphs.
  for (let i=0;i<profiles.length;i+=8) {
    await Promise.all(profiles.slice(i,i+8).map(async p=>{
      const {count,error}=await supabase.from('follows').select('following_id',{count:'exact',head:true}).eq('following_id',p.id)
      if(!error) followerCounts.set(p.id,count)
    }))
  }

  const creators = (profiles || [])
    .map((profile) => mapProfile(profile, followerCounts))
    .sort((a, b) => {
      if (b.followerCount !== a.followerCount) return b.followerCount - a.followerCount
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    })

  return { creators, error: null }
}
