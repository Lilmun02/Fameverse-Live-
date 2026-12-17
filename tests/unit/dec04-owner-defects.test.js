import { describe, expect, it, vi } from 'vitest'

vi.mock('../../src/services/supabase.js', () => ({ supabase: { rpc: vi.fn(() => Promise.resolve({ error: null })), functions: { invoke: vi.fn() } } }))

const { giftChatText, visibleChat } = await import('../../src/services/live/giftChatText.js')
const { normalizeStripePacks, formatPackPrice } = await import('../../src/services/economy/coinStore.js')
const { FIRST_VERSE_MISSIONS, normalizeFirstVerseStatus } = await import('../../src/services/firstVerse.js')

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
  const valid = { id: 'p1', coins: 500, price_cents: 499, currency: 'usd' }
  it('formats a verified USD pack', () => {
    const packs = normalizeStripePacks([valid])
    expect(packs).toHaveLength(1)
    expect(packs[0].label).toBe('500 Fame Coins')
    expect(formatPackPrice(packs[0])).toBe('$4.99')
  })
  it('rejects the entire catalog if any pack is invalid or lacks currency', () => {
    expect(() => normalizeStripePacks([valid, { ...valid, id: 'bad', coins: 0 }])).toThrow('Invalid coin pack catalog')
    expect(() => normalizeStripePacks([{ ...valid, currency: undefined }])).toThrow('Invalid coin pack catalog')
  })
})

describe('First Verse activity requirements',()=>{
  it('uses exactly the five approved activity missions',()=>{
    expect(FIRST_VERSE_MISSIONS.map(m=>m.key)).toEqual(['host_10_comment','watch_5_likes_10','story_12h','cohost_10_or_host_30','open_5_days'])
    expect(FIRST_VERSE_MISSIONS.every(m=>m.required)).toBe(true)
  })
  it('never counts old beta missions toward activity progress',()=>{
    const s=normalizeFirstVerseStatus({mission_version:2,enrolled:true,completed_required:1,required_total:5,completed_missions:['browse_home','host_10_comment']})
    expect(s.completedRequired).toBe(1)
    expect(s.progress).toBe(.2)
    expect(s.completed.has('browse_home')).toBe(false)
    expect(()=>normalizeFirstVerseStatus({enrolled:true,required_total:8})).toThrow()
  })
  it('rejects an unsupported badge award',()=>{
    expect(()=>normalizeFirstVerseStatus({mission_version:2,enrolled:true,completed_required:0,required_total:5,completed_missions:[],badge_unlocked:true})).toThrow()
  })
})
