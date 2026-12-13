import { supabase } from './supabase.js'

// Native parity: fameverse_beta_backend.dart fvFirstVerseMissions (Build 48).
// The server (get_beta_program_status / record_beta_test_mission) is the only
// authority for enrolment, completion and the badge award.
export const FIRST_VERSE_MISSIONS = Object.freeze([
  { key: 'complete_profile', title: 'Build your profile', detail: 'Save your name, username, bio or profile photo and confirm the update.', required: true },
  { key: 'browse_home', title: 'Browse Home', detail: 'Use the streaming-first Home feed and check that browsing stays smooth.', required: true },
  { key: 'browse_discover', title: 'Explore Discover', detail: 'Open Discover and browse or search creators and Live rooms.', required: true },
  { key: 'open_public_profile', title: 'Open another profile', detail: 'Open a public creator profile and make sure the profile loads correctly.', required: true },
  { key: 'follow_creator', title: 'Test following', detail: 'Follow or unfollow another creator and confirm the state updates.', required: true },
  { key: 'join_live', title: 'Join a Live', detail: 'Enter a creator Live and confirm the stream connects and exits normally.', required: true },
  { key: 'send_comment', title: 'Send a Live comment', detail: 'Post a normal comment in Live and confirm it appears correctly.', required: true },
  { key: 'view_story', title: 'View a Story', detail: 'Open a creator Story and test the Story viewer once Stories are enabled.', required: true },
  { key: 'send_gift', title: 'Gift-path check', detail: 'Optional: send a permitted beta gift and report any visual or playback issue.', required: false },
  { key: 'cohost_session', title: 'Co-host check', detail: 'Optional: complete a co-host session and verify camera/mic recovery.', required: false },
])

const MISSION_KEYS = new Set(FIRST_VERSE_MISSIONS.map((m) => m.key))

export function normalizeFirstVerseStatus(row) {
  const required = Math.max(0, Math.trunc(Number(row?.required_total) || 8))
  const done = Math.max(0, Math.trunc(Number(row?.completed_required) || 0))
  return {
    enrolled: row?.enrolled === true,
    memberStatus: row?.member_status || null,
    completedRequired: Math.min(done, required),
    requiredTotal: required,
    completedOptional: Math.max(0, Math.trunc(Number(row?.completed_optional) || 0)),
    badgeUnlocked: row?.badge_unlocked === true,
    completed: new Set(Array.isArray(row?.completed_missions) ? row.completed_missions.map(String) : []),
    progress: required > 0 ? Math.min(1, done / required) : 0,
  }
}

export async function loadFirstVerseStatus(userId) {
  const verify=async()=>{
    const {data,error}=await supabase.auth.getSession()
    if(error||!data?.session?.user?.id||(userId&&data.session.user.id!==userId))throw Error('First Verse account changed')
    return data.session.user.id
  }
  const actor=await verify()
  const { data, error } = await supabase.rpc('get_beta_program_status')
  if (error) throw error
  if(await verify()!==actor)throw Error('First Verse account changed')
  if(!Array.isArray(data)||data.length>1)throw Error('Invalid First Verse response')
  return normalizeFirstVerseStatus(data[0])
}

const pending = new Set()

// Deduplicate only concurrent requests for the same account and mission.
// A rejected mission is not a completed mission; the server remains authoritative.
export async function recordFirstVerseMission(key, userId) {
  if (!MISSION_KEYS.has(key) || !userId) return false
  const token = JSON.stringify([userId,key])
  if (pending.has(token)) return false
  pending.add(token)
  try {
    const {data:auth,error:authError}=await supabase.auth.getSession()
    if(authError||auth?.session?.user?.id!==userId)return false
    const {data,error}=await supabase.rpc('record_beta_test_mission',{p_mission_key:key})
    if(error||!Array.isArray(data)||data.length!==1||data[0]?.accepted!==true)return false
    const {data:current,error:currentError}=await supabase.auth.getSession()
    if(currentError||current?.session?.user?.id!==userId)return false
    if(data[0].badge_unlocked===true)globalThis.dispatchEvent?.(new Event('fv-first-verse-updated'))
    return true
  } catch {return false}
  finally {pending.delete(token)}
}
