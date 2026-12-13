import { supabase } from './supabase.js'

export const POLICY_VERSION = '2026-10'
const READ_PREFIX = 'fv-inbox-read:'
const ALERTED_PREFIX = 'fv-inbox-alerted:'

function text(value) { return String(value ?? '').trim() }
function time(value) { const t = Date.parse(value || ''); return Number.isFinite(t) ? t : 0 }

// Mirrors the native Build 48 rule: one stable notice only after the server confirms the unlock.
export function firstVerseNotice(rows) {
  if (!Array.isArray(rows) || rows.length !== 1) return null
  const row = rows[0] || {}
  const total = Number(row.required_total), done = Number(row.completed_required)
  if (row.enrolled !== true || row.member_status !== 'earned' || row.badge_unlocked !== true) return null
  if (!Number.isInteger(total) || total <= 0 || !Number.isInteger(done) || (done < total && row.previous_badge!==true) || !time(row.badge_unlocked_at)) return null
  return { id: 'first-verse-earned', kind: 'progression', title: 'First Verse unlocked', summary: 'Congratulations! You earned your First Verse badge.', publishedAt: row.badge_unlocked_at }
}

export function updateNotice(row) {
  const id = text(row?.id)
  if (!id) return null
  return { id: `update-${id}`, kind: 'update', title: text(row.title) || 'Fameverse update', summary: text(row.summary), version: text(row.version_label) || null, publishedAt: row.published_at || null }
}

export function awardNotice(row, userId) {
  const code = text(row?.award_code)
  if (!code || row?.user_id !== userId || !time(row.awarded_at)) return null
  const name = code.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
  return { id: `award-${code}`, kind: 'badge', title: `${name} badge awarded`, summary: 'A Fameverse recognition badge was added to your account.', publishedAt: row.awarded_at }
}

// Policy card is shown only for a server-verified record belonging to this account.
export function policyCard(rows, userId) {
  const row = Array.isArray(rows) ? rows[0] : null
  if (!row) return { status: 'not-started' }
  if (row.user_id !== userId || row.policy_version !== POLICY_VERSION) throw new Error('policy-account-mismatch')
  if (row.decision === 'accepted') return null
  return { status: row.requires_support || row.can_use_restricted === false ? 'restricted' : 'needed', deadline: row.notice_ends_at || null }
}

export function sortNotices(list) {
  const unique = new Map()
  for (const n of list) if (n && !unique.has(n.id)) unique.set(n.id, n)
  return [...unique.values()].sort((a, b) => (time(b.publishedAt) - time(a.publishedAt)) || a.id.localeCompare(b.id))
}

async function requireSession(userId) {
  const { data, error } = await supabase.auth.getSession()
  if (error || !userId || data.session?.user?.id !== userId) throw new Error('inbox-session')
}

export async function loadSystemInbox(userId) {
  await requireSession(userId)
  const [updates, program, awards, policy] = await Promise.all([
    supabase.from('app_update_notices').select('id,title,summary,version_label,published_at').eq('active', true).order('published_at', { ascending: false }).limit(25),
    supabase.rpc('get_first_verse_activity_status_v2'),
    supabase.from('profile_recognition_awards').select('user_id,award_code,awarded_at').eq('user_id', userId).limit(25),
    supabase.rpc('get_my_fameverse_policy_status', { p_policy_version: POLICY_VERSION }),
  ])
  if (updates.error) throw updates.error
  await requireSession(userId)
  const notices = (updates.data || []).map(updateNotice)
  if (!program.error) notices.push(firstVerseNotice(program.data))
  if (!awards.error) for (const row of awards.data || []) notices.push(awardNotice(row, userId))
  return { notices: sortNotices(notices), policy: policy.error ? { status: 'unknown' } : policyCard(policy.data, userId) }
}

function readSet(prefix, userId, storage) {
  try { const v = JSON.parse(storage?.getItem(prefix + userId) || '[]'); return new Set(Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []) } catch { return new Set() }
}
function writeSet(prefix, userId, set, storage) {
  try { storage?.setItem(prefix + userId, JSON.stringify([...set].slice(-200))) } catch { /* storage unavailable */ }
}
const local = () => (typeof window === 'undefined' ? null : window.localStorage)

export function loadReadIds(userId, storage = local()) { return readSet(READ_PREFIX, userId, storage) }
export function saveReadIds(userId, ids, storage = local()) { writeSet(READ_PREFIX, userId, ids, storage) }
export function loadAlertedIds(userId, storage = local()) { return readSet(ALERTED_PREFIX, userId, storage) }
export function saveAlertedIds(userId, ids, storage = local()) { writeSet(ALERTED_PREFIX, userId, ids, storage) }
