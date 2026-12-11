import { describe, expect, it } from 'vitest'
import {
  createGiftDraft, duplicateGiftDraft, editGiftDraft, getGiftPlaybackPlan, isGiftAvailable,
  reorderGiftDrafts, validateGiftDraft,
} from '../../src/components/web/gift-studio/giftStudioDraft.js'

const video = {
  objectKey: 'private/gift-a/motion.mp4', mimeType: 'video/mp4', byteLength: 2048,
  durationMs: 5000, width: 1920, height: 1080, audioTracks: 1, hasAlpha: false,
}
const thumbnail = {
  objectKey: 'private/gift-a/thumb.webp', mimeType: 'image/webp', byteLength: 512,
  width: 256, height: 256,
}
const draft = changes => createGiftDraft('gift-a', {
  name: 'Purple Flame', coinPrice: 10000, category: 'seasonal', video, thumbnail,
  ...changes,
})

describe('Gift Studio private draft domain', () => {
  it('edits independently without ever applying client-only catalog or transaction fields', () => {
    const original = draft()
    const next = editGiftDraft(original, {
      id: 'forged', status: 'published', publishedAt: '2026-12-11', creatorShare: 0,
      coinPrice: 12000, name: ' Aurora ',
    })
    expect(next).toMatchObject({ id: 'gift-a', name: 'Aurora', coinPrice: 12000, enabled: false })
    expect(next).not.toHaveProperty('status')
    expect(next).not.toHaveProperty('publishedAt')
    expect(next).not.toHaveProperty('creatorShare')
    expect(original.coinPrice).toBe(10000)
    expect(original.video).not.toBe(next.video)
  })

  it('keeps a duplicate disabled, with its own ID and without inherited availability', () => {
    const original = draft({ enabled: true, archived: true, availableUntil: '2027-01-01T00:00:00Z' })
    const copy = duplicateGiftDraft(original, 'gift-b')
    expect(copy).toMatchObject({
      id: 'gift-b', name: 'Purple Flame (copy)', enabled: false, archived: false,
      availableFrom: null, availableUntil: null, coinPrice: original.coinPrice,
    })
    expect(() => duplicateGiftDraft(original, original.id)).toThrow(/different/)
  })

  it.each([0, -5, 2.5, Infinity, Number.MAX_SAFE_INTEGER + 1, '5'])('rejects invalid draft price %s', coinPrice => {
    expect(validateGiftDraft(draft({ coinPrice }))).toHaveProperty('coinPrice')
  })

  it.each(['https://host/animation.mp4', 'blob:temp', '../secret.mp4', 'private/../secret.mp4', 'private/a%2fb.mp4'])('rejects non-canonical storage reference %s', objectKey => {
    expect(validateGiftDraft(draft({ video: { ...video, objectKey } }))).toHaveProperty('video.objectKey')
  })

  it('rejects missing media metadata, ambiguous tracks, and false alpha in MP4', () => {
    expect(validateGiftDraft(draft({ video: {
      ...video, width: 0, audioTracks: 2, hasAlpha: true, durationMs: null,
    } }))).toMatchObject({
      'video.width': expect.any(String), 'video.audioTracks': expect.any(String),
      'video.hasAlpha': expect.any(String), 'video.durationMs': expect.any(String),
    })
    expect(validateGiftDraft(draft({ video: null, thumbnail: null }))).toMatchObject({
      video: expect.any(String), thumbnail: expect.any(String),
    })
  })

  it('represents 5 to 6 seconds explicitly and never plans two audio sources', () => {
    const audio = {
      objectKey: 'private/gift-a/sound.mp3', mimeType: 'audio/mpeg',
      byteLength: 128, durationMs: 5000, audioTracks: 1,
    }
    expect(getGiftPlaybackPlan(draft({ durationMs: 6000, durationMode: 'stretch', audio }))).toMatchObject({
      durationMs: 6000, videoRate: 5 / 6, embeddedAudio: false, audioSource: 'separate',
    })
    expect(getGiftPlaybackPlan(draft({ durationMs: 6000, durationMode: 'freeze' }))).toMatchObject({
      durationMs: 6000, videoRate: 1, holdMs: 1000, embeddedAudio: true, audioSource: 'embedded',
    })
    expect(getGiftPlaybackPlan(draft({ durationMs: 6000, durationMode: 'loop' }))).toBeNull()
    expect(getGiftPlaybackPlan(draft({ durationMs: 6000, durationMode: 'loop', audio }))).toMatchObject({
      durationMs: 6000, loopVideo: true, embeddedAudio: false, audioSource: 'separate',
    })
  })

  it('expects real UTC schedule dates and uses inclusive start, exclusive end', () => {
    const item = draft({ enabled: true, availableFrom: '2026-12-24T00:00:00Z', availableUntil: '2026-12-26T00:00:00Z' })
    expect(validateGiftDraft(item)).toEqual({})
    expect(isGiftAvailable(item, Date.parse('2026-12-23T23:59:59Z'))).toBe(false)
    expect(isGiftAvailable(item, Date.parse('2026-12-24T00:00:00Z'))).toBe(true)
    expect(isGiftAvailable(item, Date.parse('2026-12-26T00:00:00Z'))).toBe(false)
    expect(isGiftAvailable(editGiftDraft(item, { archived: true }), Date.parse('2026-12-24T00:00:00Z'))).toBe(false)
    expect(validateGiftDraft(editGiftDraft(item, { availableFrom: '2026-02-30T00:00:00Z' }))).toHaveProperty('availableFrom')
    expect(validateGiftDraft(editGiftDraft(item, { availableFrom: false }))).toHaveProperty('availableFrom')
    expect(validateGiftDraft(editGiftDraft(item, { availableFrom: '2027-12-24T00:00:00Z' }))).toHaveProperty('availableUntil')
  })

  it('reorders only an exact permutation and does not mutate source entries', () => {
    const original = draft()
    const copy = duplicateGiftDraft(original, 'gift-b')
    expect(reorderGiftDrafts([original, copy], ['gift-b', 'gift-a']).map(({ id, sortOrder }) => [id, sortOrder]))
      .toEqual([['gift-b', 0], ['gift-a', 1]])
    expect(original.sortOrder).toBe(0)
    expect(() => reorderGiftDrafts([original, copy], ['gift-a', 'gift-a'])).toThrow(/exactly once/)
  })
})
