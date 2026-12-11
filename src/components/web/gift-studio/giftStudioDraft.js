// Pure, private editor model. Validation checks metadata shape, not the
// actual bytes: trusted upload/probe and catalog authorization are separate.
const editFields = [
  'name', 'coinPrice', 'category', 'sortOrder', 'enabled', 'archived',
  'availableFrom', 'availableUntil', 'durationMs', 'durationMode',
  'thumbnail', 'video', 'audio',
]
const assetFields = ['objectKey', 'mimeType', 'byteLength', 'durationMs', 'width', 'height', 'audioTracks', 'hasAlpha']
const acceptedTypes = {
  thumbnail: ['image/png', 'image/jpeg', 'image/webp'],
  video: ['video/mp4', 'video/webm'],
  audio: ['audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/wav'],
}
const modes = ['native', 'trim', 'stretch', 'freeze', 'loop']
const positiveInteger = value => Number.isSafeInteger(value) && value > 0
const cleanString = value => typeof value === 'string' ? value.trim() : value
const validId = id => typeof id === 'string' && /^[a-z0-9][a-z0-9_-]{0,127}$/i.test(id)

function copyAsset(asset) {
  if (asset == null) return null
  if (typeof asset !== 'object' || Array.isArray(asset)) return asset
  return Object.fromEntries(assetFields.filter(key => Object.hasOwn(asset, key)).map(key => [key, asset[key]]))
}

function validObjectKey(key) {
  return typeof key === 'string' && key.length <= 768 &&
    key.split('/').every(part => /^[a-z0-9][a-z0-9_.-]*$/i.test(part))
}

function timestamp(iso) {
  if (iso === null) return null
  if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(iso)) return NaN
  const unix = Date.parse(iso)
  const canonical = iso.includes('.') ? iso : iso.replace(/Z$/, '.000Z')
  return Number.isFinite(unix) && new Date(unix).toISOString() === canonical ? unix : NaN
}

export function createGiftDraft(id, fields = {}) {
  if (!validId(id)) throw new TypeError('A valid gift ID is required.')
  return editGiftDraft({
    id, name: '', coinPrice: null, category: '', sortOrder: 0, enabled: false, archived: false,
    availableFrom: null, availableUntil: null, durationMs: null, durationMode: 'native',
    thumbnail: null, video: null, audio: null,
  }, fields)
}

export function editGiftDraft(draft, changes = {}) {
  const value = { id: draft.id }
  for (const field of editFields) value[field] = Object.hasOwn(changes, field) ? changes[field] : draft[field]
  value.name = cleanString(value.name)
  value.category = cleanString(value.category)
  for (const field of ['availableFrom', 'availableUntil']) {
    const requested = cleanString(value[field])
    value[field] = requested == null || requested === '' ? null : requested
  }
  for (const field of ['thumbnail', 'video', 'audio']) value[field] = copyAsset(value[field])
  return value
}

export function duplicateGiftDraft(draft, newId) {
  if (newId === draft.id) throw new TypeError('A duplicate needs a different gift ID.')
  return createGiftDraft(newId, {
    ...draft, name: draft.name ? `${draft.name} (copy)` : '',
    enabled: false, archived: false, availableFrom: null, availableUntil: null,
  })
}

function checkAsset(asset, kind, issues) {
  if (asset === null && kind === 'audio') return
  if (!asset || typeof asset !== 'object' || Array.isArray(asset)) {
    issues[kind] = 'Select media for this field.'
    return
  }
  const require = (property, valid, message) => {
    if (!valid) issues[`${kind}.${property}`] = message
  }
  require('objectKey', validObjectKey(asset.objectKey), 'Use a valid storage object key, not a browser or public URL.')
  require('mimeType', acceptedTypes[kind].includes(asset.mimeType), 'Unsupported media type.')
  require('byteLength', positiveInteger(asset.byteLength), 'File size must be positive.')
  if (kind !== 'audio') {
    require('width', positiveInteger(asset.width), 'Image width is missing or invalid.')
    require('height', positiveInteger(asset.height), 'Image height is missing or invalid.')
  }
  if (kind !== 'thumbnail') {
    require('durationMs', positiveInteger(asset.durationMs), 'Measured media duration is missing or invalid.')
    const tracksValid = kind === 'audio' ? asset.audioTracks === 1 : [0, 1].includes(asset.audioTracks)
    require('audioTracks', tracksValid, 'Media must not contain multiple audio tracks.')
  }
  if (kind === 'video') {
    require('hasAlpha', typeof asset.hasAlpha === 'boolean' && !(asset.mimeType === 'video/mp4' && asset.hasAlpha),
      'Transparency needs a compatible animation format. Ordinary MP4 does not provide transparency.')
  }
}

function timingIssues(draft, issues) {
  const { video, audio, durationMs, durationMode } = draft
  const natural = video?.durationMs
  if (!modes.includes(durationMode)) issues.durationMode = 'Select a supported playback mode.'
  if (durationMs !== null && !positiveInteger(durationMs)) issues.durationMs = 'Enter an exact positive duration in milliseconds.'
  if (!positiveInteger(natural) || Object.hasOwn(issues, 'durationMs')) return
  const target = durationMs ?? natural
  if ((durationMode === 'native' && target !== natural) ||
      (durationMode === 'trim' && target > natural) ||
      (['freeze', 'loop'].includes(durationMode) && target < natural)) {
    issues.durationMode = 'The selected mode does not fit the source and target durations.'
  }
  if (durationMode === 'loop' && target > natural && video.audioTracks === 1 && audio === null) {
    issues.durationMode = 'Looping an animation with embedded audio requires one separate audio file so sound does not replay.'
  }
}

export function validateGiftDraft(draft) {
  const issues = {}
  if (!validId(draft.id)) issues.id = 'Gift ID is invalid.'
  if (typeof draft.name !== 'string' || !draft.name.trim()) issues.name = 'Gift name is required.'
  if (typeof draft.category !== 'string' || !draft.category.trim()) issues.category = 'Choose a gift category.'
  if (!positiveInteger(draft.coinPrice)) issues.coinPrice = 'Coin price must be a positive whole number.'
  if (!Number.isSafeInteger(draft.sortOrder) || draft.sortOrder < 0) issues.sortOrder = 'Sort order must be a non-negative whole number.'
  if (typeof draft.enabled !== 'boolean') issues.enabled = 'Choose whether the gift is enabled.'
  if (typeof draft.archived !== 'boolean') issues.archived = 'Archive state is invalid.'
  const start = timestamp(draft.availableFrom)
  const end = timestamp(draft.availableUntil)
  if (Number.isNaN(start)) issues.availableFrom = 'Use a valid UTC start timestamp.'
  if (Number.isNaN(end) || (start !== null && end !== null && end <= start)) issues.availableUntil = 'Use a valid UTC end timestamp after the start.'
  for (const kind of Object.keys(acceptedTypes)) checkAsset(draft[kind], kind, issues)
  timingIssues(draft, issues)
  return issues
}

// This answers the editor's availability question; it is not a public catalog
// check. Only an authorized, published snapshot belongs in the public tray.
export function isGiftAvailable(draft, nowMs) {
  if (draft.enabled !== true || draft.archived !== false || !Number.isFinite(nowMs)) return false
  const start = timestamp(draft.availableFrom)
  const end = timestamp(draft.availableUntil)
  return (start === null || nowMs >= start) && (end === null || nowMs < end)
}

// The player must honor this plan. No media is re-encoded or played here.
export function getGiftPlaybackPlan(draft) {
  if (Object.keys(validateGiftDraft(draft)).length > 0) return null
  const { video, audio, durationMode } = draft
  const durationMs = draft.durationMs ?? video.durationMs
  const videoRate = durationMode === 'stretch' ? video.durationMs / durationMs : 1
  const audioSource = audio ? 'separate' : video.audioTracks === 1 ? 'embedded' : 'none'
  return {
    durationMs,
    videoRate,
    holdMs: durationMode === 'freeze' ? durationMs - video.durationMs : 0,
    loopVideo: durationMode === 'loop' && durationMs > video.durationMs,
    embeddedAudio: audioSource === 'embedded',
    audioSource,
    audioRate: durationMode === 'stretch' && audio ? audio.durationMs / durationMs : videoRate,
    audioEndMs: audioSource === 'none' ? 0 : durationMode === 'stretch'
      ? durationMs : Math.min(durationMs, audio?.durationMs ?? video.durationMs),
    hasAlpha: video.hasAlpha,
  }
}

export function reorderGiftDrafts(drafts, ids) {
  const byId = new Map(drafts.map(draft => [draft.id, draft]))
  if (byId.size !== drafts.length || ids.length !== drafts.length ||
      new Set(ids).size !== ids.length || ids.some(id => !byId.has(id))) {
    throw new TypeError('The new order must include each gift exactly once.')
  }
  return ids.map((id, sortOrder) => editGiftDraft(byId.get(id), { sortOrder }))
}
