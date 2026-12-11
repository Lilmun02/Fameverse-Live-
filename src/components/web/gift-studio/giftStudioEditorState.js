import { createGiftDraft, duplicateGiftDraft, editGiftDraft } from './giftStudioDraft.js'

export const withRevision = (draft, changes = {}) => ({ ...editGiftDraft(draft, changes), revision: draft.revision })

export const newGiftRecord = (id, sortOrder) => ({ ...createGiftDraft(id, { sortOrder }), revision: 0 })

export const copyGiftRecord = (draft, id, sortOrder) =>
  ({ ...duplicateGiftDraft(draft, id), sortOrder, revision: 0 })

export const sortGifts = gifts => [...gifts].sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id))

export const nextGiftOrder = gifts => gifts.reduce((largest, gift) => Math.max(largest, gift.sortOrder), -1) + 1

export function utcDateInput(value) {
  return value?.replace(/Z$/, '') ?? ''
}

export function utcTimestamp(value) {
  if (!value) return null
  const utc = new Date(value + 'Z')
  return Number.isFinite(utc.getTime()) ? utc.toISOString() : value
}
