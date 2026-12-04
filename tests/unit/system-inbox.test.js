import { describe, expect, it, vi } from 'vitest'
vi.mock('../../src/services/supabase.js', () => ({ supabase: {} }))
import { awardNotice, firstVerseNotice, loadReadIds, policyCard, saveReadIds, sortNotices, updateNotice } from '../../src/services/systemInbox.js'

const self = 'user-a'
const earned = { enrolled: true, member_status: 'earned', completed_required: 5, required_total: 5, badge_unlocked: true, badge_unlocked_at: '2026-12-04T09:00:00Z' }

function memoryStorage() {
  const map = new Map()
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)) }
}

describe('system inbox', () => {
  it('derives First Verse only from a confirmed server unlock', () => {
    expect(firstVerseNotice([earned])?.id).toBe('first-verse-earned')
    expect(firstVerseNotice([{ ...earned, completed_required: 4 }])).toBeNull()
    expect(firstVerseNotice([{ ...earned, member_status: 'enrolled' }])).toBeNull()
    expect(firstVerseNotice([{ ...earned, badge_unlocked_at: null }])).toBeNull()
    expect(firstVerseNotice([earned, earned])).toBeNull()
    expect(firstVerseNotice(null)).toBeNull()
  })

  it('never fabricates notices from empty rows and ignores other accounts', () => {
    expect(updateNotice({})).toBeNull()
    expect(updateNotice({ id: 7, title: '' }).title).toBe('Fameverse update')
    expect(awardNotice({ user_id: 'user-b', award_code: 'appreciation', awarded_at: '2026-12-01' }, self)).toBeNull()
    expect(awardNotice({ user_id: self, award_code: 'founding_supporter', awarded_at: '2026-12-01' }, self).title).toBe('Founding Supporter badge awarded')
  })

  it('shows the policy card until acceptance and rejects mismatched records', () => {
    expect(policyCard([], self)).toEqual({ status: 'not-started' })
    expect(policyCard([{ user_id: self, policy_version: '2026-10', decision: 'accepted' }], self)).toBeNull()
    expect(policyCard([{ user_id: self, policy_version: '2026-10', decision: 'unsigned', can_use_restricted: true }], self).status).toBe('needed')
    expect(policyCard([{ user_id: self, policy_version: '2026-10', decision: 'declined', can_use_restricted: false }], self).status).toBe('restricted')
    expect(() => policyCard([{ user_id: 'user-b', policy_version: '2026-10', decision: 'accepted' }], self)).toThrow()
  })

  it('deduplicates by id and orders newest first', () => {
    const list = sortNotices([{ id: 'a', publishedAt: '2026-01-01' }, { id: 'b', publishedAt: '2026-03-01' }, { id: 'a', publishedAt: '2026-05-01' }, null])
    expect(list.map((n) => n.id)).toEqual(['b', 'a'])
  })

  it('keeps read state per account', () => {
    const storage = memoryStorage()
    saveReadIds(self, new Set(['update-1']), storage)
    expect([...loadReadIds(self, storage)]).toEqual(['update-1'])
    expect(loadReadIds('user-b', storage).size).toBe(0)
    storage.setItem('fv-inbox-read:' + self, '{broken')
    expect(loadReadIds(self, storage).size).toBe(0)
  })
})
