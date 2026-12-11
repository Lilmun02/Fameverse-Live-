import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import GiftStudio from '../../src/components/web/gift-studio/GiftStudio.jsx'
import { withRevision, sortGifts, newGiftRecord, utcDateInput, utcTimestamp } from '../../src/components/web/gift-studio/giftStudioEditorState.js'

describe('Gift Studio editor', () => {
  it('renders as an embedded editor with an accessible gift list', () => {
    const markup = renderToStaticMarkup(React.createElement(GiftStudio, { gateway: {} }))
    expect(markup).toContain('Gift Studio')
    expect(markup).toContain('New gift')
    expect(markup).not.toContain('Admin Panel')
  })

  it('preserves optimistic revision and disables newly created gifts', () => {
    const draft = newGiftRecord('gift-id', 2)
    expect(draft).toMatchObject({ revision: 0, enabled: false, sortOrder: 2 })
    expect(withRevision({ ...draft, name: ' Storm ' }).name).toBe('Storm')
  })

  it('sorts by persistent positions without discarding revisions', () => {
    const a = { ...newGiftRecord('a', 5), revision: 2 }
    const b = { ...newGiftRecord('b', 1), revision: 3 }
    expect(sortGifts([a, b]).map(gift => [gift.id, gift.sortOrder, gift.revision]))
      .toEqual([['b', 1, 3], ['a', 5, 2]])
  })
  it('round trips schedule inputs without using the device timezone', () => {
    const stored = utcTimestamp('2026-12-19T12:00')
    expect(stored).toBe('2026-12-19T12:00:00.000Z')
    expect(utcTimestamp(utcDateInput(stored))).toBe(stored)
    expect(utcTimestamp('')).toBe(null)
  })
})
