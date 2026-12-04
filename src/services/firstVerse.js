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

export async function loadFirstVerseStatus() {
  const { data, error } = await supabase.rpc('get_beta_program_status')
  if (error) throw error
  return normalizeFirstVerseStatus(Array.isArray(data) ? data[0] : data)
}

const recorded = new Set()

// Fire-and-forget, deduplicated per page session. The server ignores keys for
// accounts that are not enrolled, unsigned, owner or admin.
export function recordFirstVerseMission(key) {
  if (!MISSION_KEYS.has(key) || recorded.has(key)) return
  recorded.add(key)
  supabase.rpc('record_beta_test_mission', { p_mission_key: key }).then(({ error }) => {
    if (error) recorded.delete(key)
  }, () => recorded.delete(key))
}
