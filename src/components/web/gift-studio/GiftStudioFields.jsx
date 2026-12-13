import React from 'react'
import { utcDateInput, utcTimestamp } from './giftStudioEditorState.js'

const numeric = value => value === '' ? null : Number(value)

export function GiftStudioFields({ draft, edit }) {
  return <div className="gift-studio-fields">
    <label>Gift name <input value={draft.name} maxLength="100"
      onChange={event => edit({ name: event.target.value })} /></label>
    <label>Coin price <input type="number" min="1" step="1" value={draft.coinPrice ?? ''}
      onChange={event => edit({ coinPrice: numeric(event.target.value) })} /></label>
    <label>Category <input value={draft.category} maxLength="80"
      onChange={event => edit({ category: event.target.value })} /></label>
    <label>Sort position <input type="number" min="0" step="1" value={draft.sortOrder ?? ''}
      onChange={event => edit({ sortOrder: numeric(event.target.value) })} /></label>
    <label><input type="checkbox" checked={draft.enabled} disabled={draft.archived}
      onChange={event => edit({ enabled: event.target.checked })} /> Enabled</label>
    <label>Available from (UTC) <input type="datetime-local" step="1" value={utcDateInput(draft.availableFrom)}
      onChange={event => edit({ availableFrom: utcTimestamp(event.target.value) })} /></label>
    <label>Available until (UTC) <input type="datetime-local" step="1" value={utcDateInput(draft.availableUntil)}
      onChange={event => edit({ availableUntil: utcTimestamp(event.target.value) })} /></label>
    <label>Playback duration <select aria-label="Playback duration" value={draft.durationMode}
      onChange={event => edit({ durationMode: event.target.value, durationMs: null })}>
      {!['native', 'trim', 'freeze'].includes(draft.durationMode) && <option disabled value={draft.durationMode}>Unsupported saved mode</option>}
      <option value="native">Source duration</option>
      <option value="trim">Trim</option>
      <option value="freeze">Hold last frame</option>
    </select></label>
    {['trim', 'freeze'].includes(draft.durationMode) && <label>{draft.durationMode === 'freeze' ? 'Hold until (milliseconds)' : 'Trim to (milliseconds)'} <input type="number" min="1" step="1" value={draft.durationMs ?? ''}
      onChange={event => edit({ durationMs: numeric(event.target.value) })} /></label>}
  </div>
}

const fields = [
  { kind: 'thumbnail', label: 'Thumbnail', accept: 'image/png,image/jpeg,image/webp' },
  { kind: 'video', label: 'Animation', accept: 'video/mp4,video/webm' },
  { kind: 'audio', label: 'Separate audio', accept: 'audio/mpeg,audio/mp4,audio/aac,audio/wav' },
]

export function GiftStudioMedia({ draft, edit, upload, isSaved }) {
  return <fieldset>
    <legend>Private media</legend>
    {!isSaved && <p>Save the draft before uploading.</p>}
    {fields.map(({ kind, label, accept }) => <div key={kind} className="gift-studio-asset">
      <label>{label} <input type="file" accept={accept} disabled={!isSaved}
        onChange={event => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          upload(kind, file)
        }} /></label>
      <span>{draft[kind] ? `Attached${draft[kind].durationMs ? ` · ${draft[kind].durationMs} ms` : ''}` : 'No file attached'}</span>
      {draft[kind] && <button type="button" onClick={() => edit({ [kind]: null })}>Remove {label.toLowerCase()}</button>}
    </div>)}
    <p>Separate audio replaces any embedded track. Check playback before publishing.</p>
  </fieldset>
}
