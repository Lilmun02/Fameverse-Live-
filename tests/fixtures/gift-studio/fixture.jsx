import React from 'react'
import { createRoot } from 'react-dom/client'
import GiftStudio from '../../../src/components/web/gift-studio/GiftStudio.jsx'

const records = new Map()
const snapshots = new Map()
const assets = new Map()

function save(gift) {
  const existing = records.get(gift.id)
  if ((existing?.revision ?? 0) !== gift.revision) throw new Error('revision conflict')
  const next = { ...gift, revision: gift.revision + 1 }
  snapshots.set(gift.id, [...(snapshots.get(gift.id) ?? []), next])
  records.set(gift.id, next)
  return next
}

const gateway = {
  publicationLabel: 'private QA fixture',
  async list() { return [...records.values()] },
  async save(gift) { return save(gift) },
  async upload({ giftId, kind, file }) {
    const objectKey = `fixture/${giftId}/${kind}`
    assets.set(objectKey, file)
    return { objectKey, mimeType: file.type, byteLength: file.size,
      ...(kind !== 'audio' ? { width: 16, height: 16 } : {}),
      ...(kind !== 'thumbnail' ? { durationMs: 1000, audioTracks: kind === 'audio' ? 1 : 0 } : {}),
      ...(kind === 'video' ? { hasAlpha: false } : {}),
    }
  },
  async preview({ objectKey }) { return { url: URL.createObjectURL(assets.get(objectKey)) } },
  releasePreview: URL.revokeObjectURL,
  async revisions(id) { return snapshots.get(id).map(item => ({ revision: item.revision })) },
  async recover({ giftId, expectedRevision, revisionId }) {
    return save({ ...snapshots.get(giftId).find(item => item.revision === revisionId), revision: expectedRevision })
  },
  async publish({ giftId, expectedRevision, confirmed }) {
    if (!confirmed || records.get(giftId).revision !== expectedRevision) throw new Error('incorrect publish revision')
    return records.get(giftId)
  },
}
createRoot(document.getElementById('app')).render(<GiftStudio gateway={gateway} />)
