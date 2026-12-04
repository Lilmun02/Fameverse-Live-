import { describe, expect, it, vi } from 'vitest'

vi.mock('../../src/services/supabase.js', () => ({ supabase: { rpc: vi.fn(() => Promise.resolve({ error: null })), functions: { invoke: vi.fn() } } }))

const { giftChatText, visibleChat } = await import('../../src/services/live/giftChatText.js')
const { normalizeStripePacks, formatPackPrice } = await import('../../src/services/economy/coinStore.js')
const { FIRST_VERSE_MISSIONS, normalizeFirstVerseStatus, recordFirstVerseMission } = await import('../../src/services/firstVerse.js')
const { supabase } = await import('../../src/services/supabase.js')

describe('live chat native parity', () => {
  it('names the gift instead of "sent 1 gift"', () => {
    expect(giftChatText({ label: 'Rose', activityEmoji: '🌹', cost: 1 }, 1)).toBe('🌹 sent Rose')
    expect(giftChatText({ label: 'Rose', activityEmoji: '🌹', cost: 1 }, 5)).toBe('🌹 Rose · 5x combo · 5 coins')
  })
  it('shows only the latest six lines', () => {
    const rows = Array.from({ length: 9 }, (_, i) => ({ id: i }))
    expect(visibleChat(rows).map((r) => r.id)).toEqual([3, 4, 5, 6, 7, 8])
  })
})

describe('coin store', () => {
  it('drops invalid packs and formats prices', () => {
    const packs = normalizeStripePacks([{ id: 'p1', coins: 500, price_cents: 499 }, { id: '', coins: 1, price_cents: 1 }, { id: 'x', coins: 0, price_cents: 100 }])
    expect(packs).toHaveLength(1)
    expect(packs[0].label).toBe('500 Fame Coins')
    expect(formatPackPrice(packs[0])).toBe('$4.99')
  })
})

describe('First Verse', () => {
  it('matches the server mission set (8 required, 2 bonus)', () => {
    expect(FIRST_VERSE_MISSIONS.filter((m) => m.required)).toHaveLength(8)
    expect(FIRST_VERSE_MISSIONS.filter((m) => !m.required).map((m) => m.key)).toEqual(['send_gift', 'cohost_session'])
  })
  it('never reports more progress than the server', () => {
    const s = normalizeFirstVerseStatus({ enrolled: true, completed_required: 12, required_total: 8, completed_missions: ['browse_home'] })
    expect(s.completedRequired).toBe(8)
    expect(s.progress).toBe(1)
    expect(s.completed.has('browse_home')).toBe(true)
    expect(normalizeFirstVerseStatus(null).enrolled).toBe(false)
  })
  it('records each mission once per session and ignores unknown keys', async () => {
    recordFirstVerseMission('browse_home'); recordFirstVerseMission('browse_home'); recordFirstVerseMission('hack')
    await Promise.resolve()
    expect(supabase.rpc).toHaveBeenCalledTimes(1)
    expect(supabase.rpc).toHaveBeenCalledWith('record_beta_test_mission', { p_mission_key: 'browse_home' })
  })
})
