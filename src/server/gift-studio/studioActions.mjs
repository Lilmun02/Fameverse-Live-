import { editGiftDraft, getGiftPlaybackPlan, validateGiftDraft } from '../../components/web/gift-studio/giftStudioDraft.js'

export const STUDIO_CONTRACT = 'gift-studio-v1'
const kinds = ['video', 'thumbnail', 'audio']
const idPattern = /^[a-z0-9][a-z0-9_-]{0,127}$/i
const keyPattern = /^(?:video|thumbnail|audio)\/[a-z0-9_-]{1,128}$/i
const durationCap = 30_000

function error(status, message) {
  return Object.assign(new Error(message), { status })
}
function giftId(value) {
  if (typeof value !== 'string' || !idPattern.test(value)) throw error(400, 'Invalid gift ID.')
  return value
}
function revision(value) {
  if (!Number.isSafeInteger(value) || value < 0) throw error(400, 'Invalid gift revision.')
  return value
}
function mediaKind(value) {
  if (!kinds.includes(value)) throw error(400, 'Invalid media kind.')
  return value
}
function assetKey(value, kind) {
  if (typeof value !== 'string' || !keyPattern.test(value) || !value.startsWith(kind + '/')) {
    throw error(400, 'Invalid private media reference.')
  }
  return value
}

export function createStudioActions({ mode, canManage, records, assets }) {
  // This module never publishes to the public catalog. Do not place public
  // activation behind this private-stage capability.
  if (mode !== 'private-qa') throw new TypeError('Only isolated private QA publication is wired.')
  async function canonical(actor, input) {
    const value = editGiftDraft({ id:giftId(input?.id) }, input)
    for (const kind of kinds) {
      if (input[kind] == null) { value[kind] = null; continue }
      const objectKey = assetKey(input[kind]?.objectKey, kind)
      const verified = await assets.lookup(actor, objectKey, kind)
      if (!verified || verified.objectKey !== objectKey) throw error(400, 'Upload this media before attaching it.')
      value[kind] = verified
    }
    if (typeof value.name !== 'string' || value.name.length > 100 ||
        typeof value.category !== 'string' || value.category.length > 80 ||
        (value.coinPrice !== null && (!Number.isSafeInteger(value.coinPrice) || value.coinPrice < 1)) ||
        !Number.isSafeInteger(value.sortOrder) || value.sortOrder < 0 ||
        typeof value.enabled !== 'boolean' || typeof value.archived !== 'boolean' ||
        [value.availableFrom, value.availableUntil].some(v => v !== null && (typeof v !== 'string' || v.length > 24)) ||
        (value.durationMs !== null && (!Number.isSafeInteger(value.durationMs) || value.durationMs < 1)) ||
        !['native','trim','stretch','freeze','loop'].includes(value.durationMode)) {
      throw error(400, 'The draft contains unsupported fields.')
    }
    return value
  }
  async function requireGift(actor, id) {
    const row = await records.read(actor, giftId(id))
    if (!row) throw error(404, 'Draft not found.')
    return row
  }
  async function prepareRender(actor, row) {
    const value = await canonical(actor, row)
    if (Object.keys(validateGiftDraft(value)).length) throw error(400, 'Resolve the draft validation issues first.')
    const plan = getGiftPlaybackPlan(value)
    if (value.video.mimeType !== 'video/mp4' || value.video.playbackCompatible !== true ||
        !['native','trim','freeze'].includes(value.durationMode) ||
        (value.durationMode === 'freeze' && !(plan.holdMs > 0)) || plan.durationMs > durationCap) {
      throw error(400, 'QA publication needs a BT.709 H.264 MP4 and a supported duration of at most 30 seconds.')
    }
    const render = value.audio || plan.durationMs !== value.video.durationMs
      ? await assets.render(actor, value, plan) : value.video
    if (!render?.playbackCompatible || Math.abs(render.durationMs - plan.durationMs) > 80 ||
        render.audioTracks !== (plan.audioSource === 'none' ? 0 : 1)) {
      throw error(400, 'The normalized animation could not be verified.')
    }
    return render
  }
  return async (actor, operation, input = {}) => {
    if (!actor || await canManage(actor) !== true) throw error(403, 'Gift Studio access denied.')
    if (operation === 'list') return records.list(actor)
    if (operation === 'save') {
      const payload = await canonical(actor, input.gift)
      return records.change({actor, giftId:payload.id, expectedRevision:revision(input.expectedRevision), operation:'save', payload})
    }
    const id = giftId(input.giftId)
    if (operation === 'revisions') return records.revisions(actor, id)
    if (operation === 'upload') {
      await requireGift(actor, id)
      return assets.put(actor, mediaKind(input.kind), input.file)
    }
    if (operation === 'preview') {
      const row = await requireGift(actor, id)
      const kind = mediaKind(input.kind)
      const key = assetKey(input.objectKey, kind)
      if (input.normalizedHold === true &&
          (kind !== 'video' || row.durationMode !== 'freeze' || row.video?.objectKey !== key)) {
        throw error(400, 'A saved hold-last-frame draft is required.')
      }
      if (input.normalizedHold === true && row.revision !== revision(input.expectedRevision)) {
        throw error(409, 'This draft changed. Reload it before previewing.')
      }
      const metadata = input.normalizedHold === true ? await prepareRender(actor, row) : await assets.lookup(actor, key, kind)
      if (await canManage(actor) !== true) throw error(403, 'Gift Studio access denied.')
      const bytes = metadata && await assets.read(actor, metadata.objectKey, kind)
      if (!bytes || !metadata) throw error(404, 'Private media is unavailable.')
      return {bytes, mimeType:metadata.mimeType}
    }
    if (operation === 'recover') {
      return records.change({actor, giftId:id, expectedRevision:revision(input.expectedRevision),
        operation:'rollback', restore:revision(input.revisionId), confirmed:true})
    }
    if (operation === 'publish') {
      if (input.confirmed !== true) throw error(400, 'Confirm private QA publication.')
      const row = await requireGift(actor, id)
      const expectedRevision = revision(input.expectedRevision)
      if (row.revision !== expectedRevision) throw error(409, 'This draft changed. Reload it before publishing.')
      const render = await prepareRender(actor, row)
      return records.change({actor, giftId:id, expectedRevision, operation:'stage_qa', confirmed:true, render})
    }
    throw error(400, 'Unsupported Gift Studio operation.')
  }
}
