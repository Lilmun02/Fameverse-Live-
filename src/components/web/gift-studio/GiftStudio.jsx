import React, { useEffect, useRef, useState } from 'react'
import { getGiftPlaybackPlan, validateGiftDraft } from './giftStudioDraft.js'
import { copyGiftRecord, nextGiftOrder, newGiftRecord, sortGifts, withRevision } from './giftStudioEditorState.js'
import { GiftStudioFields, GiftStudioMedia } from './GiftStudioFields.jsx'
import PrivateGiftPreview from './PrivateGiftPreview.jsx'
import './giftStudio.css'

const updateList = (list, gift) => sortGifts([...list.filter(item => item.id !== gift.id), gift])

export default function GiftStudio({ gateway }) {
  const [ready, setReady] = useState(false)
  const [list, setList] = useState([])
  const [draft, setDraft] = useState(null)
  const [history, setHistory] = useState([])
  const [preview, setPreview] = useState(null)
  const [dirty, setDirty] = useState(false)
  const [working, setWorking] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [confirmation, setConfirmation] = useState(null)
  const generation = useRef(null)
  const pending = useRef(false)

  useEffect(() => {
    const session = {}
    generation.current = session
    pending.current = true
    setWorking('Loading gifts')
    setReady(false)
    setList([])
    setDraft(null)
    setHistory([])
    setPreview(null)
    setConfirmation(null)
    setDirty(false)
    setMessage('')
    setError('')
    Promise.resolve().then(() => gateway?.list()).then(result => {
      if (!Array.isArray(result)) throw new Error()
      if (generation.current === session) {
        setList(sortGifts(result))
        setReady(true)
      }
    }).catch(() => {
      if (generation.current === session) setError('Gift Studio could not load. Reopen it from the authorized Admin Panel.')
    }).finally(() => {
      if (generation.current === session) {
        pending.current = false
        setWorking('')
      }
    })
    return () => { generation.current = null }
  }, [gateway])

  useEffect(() => () => {
    if (preview) for (const kind of ['thumbnail', 'video', 'audio']) {
      if (preview[kind]) gateway?.releasePreview?.(preview[kind])
    }
  }, [preview, gateway])

  function run(label, action, onSuccess, success) {
    const session = generation.current
    if (pending.current || !session) return
    pending.current = true
    setWorking(label)
    setMessage('')
    setError('')
    Promise.resolve().then(() => {
      if (generation.current !== session) return undefined
      return action()
    }).then(result => {
      if (generation.current === session) {
        onSuccess(result)
        if (success) setMessage(success)
      }
    }).catch(() => {
      if (generation.current === session) setError(label + ' failed. Check your access and data, then try again.')
    }).finally(() => {
      if (generation.current === session) {
        pending.current = false
        setWorking('')
      }
    })
  }

  function select(value, edited = false) {
    setDraft(value)
    setDirty(edited)
    setHistory([])
    setPreview(null)
    setConfirmation(null)
    setError('')
    setMessage('')
  }

  function switchDraft(value, edited = false) {
    if (dirty) {
      setConfirmation({ title: 'Discard unsaved changes?', actionLabel: 'Discard changes', act: () => select(value, edited) })
    } else select(value, edited)
  }

  function edit(changes) {
    setDraft(current => ({ ...current, ...changes }))
    setDirty(true)
    setPreview(null)
    setConfirmation(null)
  }

  function saved(gift) {
    if (!gift || !Number.isSafeInteger(gift.revision) || gift.revision < 1) throw new Error()
    select(gift)
    setList(current => updateList(current, gift))
  }

  function save() {
    if (!draft.name?.trim()) {
      setError('Enter a gift name before saving.')
      return
    }
    if (!Number.isSafeInteger(draft.sortOrder) || draft.sortOrder < 0) {
      setError('Enter a non-negative whole number for the sort position.')
      return
    }
    run('Saving draft', () => gateway.save(withRevision(draft)), saved, 'Draft saved.')
  }

  function upload(kind, file) {
    if (!file) return
    run('Uploading ' + kind, () => gateway.upload({ giftId: draft.id, kind, file }),
      asset => {
        if (!asset?.objectKey) throw new Error()
        edit({ [kind]: asset })
      }, 'Uploaded privately. Save the draft to keep this media attached.')
  }

  function openPreview() {
    const plan = getGiftPlaybackPlan(withRevision(draft))
    const hold = draft.durationMode === 'freeze'
    if (hold && dirty) {
      setError('Save this draft before previewing the held frame.')
      return
    }
    if (!plan || (draft.durationMode === 'trim' && draft.durationMs === null) ||
        (hold && plan.holdMs <= 0) || plan.videoRate !== 1 || plan.loopVideo || plan.audioRate !== 1) {
      setError('Complete the required fields and choose Source duration, Trim, or Hold last frame before previewing.')
      return
    }
    setPreview(null)
    run('Opening private preview', async () => {
      const media = await Promise.allSettled(['thumbnail', 'video', 'audio'].map(async kind => {
        const objectKey = draft[kind]?.objectKey
        if (!objectKey || (hold && kind === 'audio')) return [kind, null]
        const response = await gateway.preview({ giftId: draft.id, objectKey, kind,
          ...(hold && kind === 'video' ? {normalizedHold:true,expectedRevision:draft.revision} : {}),
        })
        const url = new URL(response?.url)
        if (url.protocol !== 'blob:' || url.username || url.password) throw new Error()
        return [kind, url.href]
      }))
      const resolved = media.filter(item => item.status === 'fulfilled').map(item => item.value)
      if (resolved.length !== media.length) {
        for (const [, url] of resolved) if (url) gateway.releasePreview?.(url)
        throw new Error()
      }
      return { ...Object.fromEntries(resolved), plan:hold ? { ...plan, embeddedAudio:plan.audioSource !== 'none' } : plan }
    }, setPreview)
  }

  function requestPublish() {
    const draftIssues = validateGiftDraft(withRevision(draft))
    const plan = getGiftPlaybackPlan(withRevision(draft))
    if (Object.keys(draftIssues).length || !plan || (draft.durationMode === 'trim' && draft.durationMs === null) || plan.videoRate !== 1 || (draft.durationMode === 'freeze' && plan.holdMs <= 0) ||
        plan.loopVideo || plan.audioRate !== 1) {
      setError('Fix the publish requirements below. Only Source duration, Trim, and Hold last frame are supported.')
      return
    }
    setConfirmation({
      title: `Publish this saved revision to ${gateway.publicationLabel ?? 'private QA'}?`,
      actionLabel: 'Confirm publish',
      act: () => run('Publishing revision', () => gateway.publish({
        giftId: draft.id, expectedRevision: draft.revision, confirmed: true,
      }), saved, `Revision published to ${gateway.publicationLabel ?? 'private QA'}.`),
    })
  }

  const issues = draft ? Object.values(validateGiftDraft(withRevision(draft))) : []
  const disabled = Boolean(working) || !ready || Boolean(confirmation)
  const isSaved = draft?.revision > 0

  return <section className="gift-studio" aria-labelledby="gift-studio-title" aria-busy={Boolean(working)}>
    <h2 id="gift-studio-title">Gift Studio</h2>
    <p>Edit privately. Saving a draft does not change the live catalog.</p>
    {working && <p role="status">{working}…</p>}
    {message && <p role="status">{message}</p>}
    {error && <p role="alert">{error}</p>}
    <button type="button" disabled={disabled} onClick={() => switchDraft(
      newGiftRecord(crypto.randomUUID(), nextGiftOrder(list)), true,
    )}>New gift</button>
    <label>Saved gifts <select value={isSaved ? draft.id : ''} disabled={disabled}
      onChange={event => {
        const record = list.find(gift => gift.id === event.target.value)
        if (record) switchDraft(record)
      }}>
      <option value="" disabled>Select a gift</option>
      {list.map(gift => <option key={gift.id} value={gift.id}>
        {gift.name}{gift.archived ? ' (archived)' : ''}
      </option>)}
    </select></label>
    {confirmation && <fieldset aria-label={confirmation.title}>
      <legend>{confirmation.title}</legend>
      <button type="button" onClick={() => {
        setConfirmation(null)
        confirmation.act()
      }}>{confirmation.actionLabel}</button>
      <button type="button" onClick={() => setConfirmation(null)}>Cancel</button>
    </fieldset>}
    {draft && <fieldset disabled={disabled}>
      <legend>{isSaved ? `Editing revision ${draft.revision}` : 'New draft'}</legend>
      <GiftStudioFields draft={draft} edit={edit} />
      <GiftStudioMedia draft={draft} edit={edit} upload={upload} isSaved={isSaved} />
      <button type="button" onClick={save}>Save draft</button>
      <button type="button" onClick={() => switchDraft(
        copyGiftRecord(draft, crypto.randomUUID(), nextGiftOrder(list)), true,
      )}>Duplicate as disabled draft</button>
      <button type="button" onClick={() => edit(draft.archived
        ? { archived: false, enabled: false } : { archived: true, enabled: false })}>
        {draft.archived ? 'Restore as disabled' : 'Archive'}
      </button>
      <button type="button" disabled={!isSaved} onClick={openPreview}>Private preview</button>
      <button type="button" disabled={!isSaved || dirty || gateway?.canPublish === false} onClick={requestPublish}>Review for publishing</button>
      <button type="button" disabled={!isSaved || dirty} onClick={() => run(
        'Loading revisions', () => gateway.revisions(draft.id), setHistory,
        'Revision history loaded.',
      )}>Revision history</button>
      {history.length > 0 && <ul aria-label="Saved revisions">{history.map(item =>
        <li key={item.revision}>Revision {item.revision}{' '}
          <button type="button" disabled={dirty || item.revision === draft.revision} onClick={() => setConfirmation({
            title: `Recover revision ${item.revision} as a new draft?`, actionLabel: 'Recover revision',
            act: () => run('Recovering revision', () => gateway.recover({
              giftId: draft.id, expectedRevision: draft.revision, revisionId: item.revision,
            }), saved, 'Previous revision recovered as a draft.'),
          })}>Recover</button>
        </li>)}</ul>}
      {dirty && <p>Unsaved changes</p>}
      {issues.length > 0 && <details><summary>Publish requirements ({issues.length})</summary>
        <ul>{[...new Set(issues)].map(issue => <li key={issue}>{issue}</li>)}</ul>
      </details>}
      {preview && <PrivateGiftPreview preview={preview} close={() => setPreview(null)} />}
    </fieldset>}
  </section>
}
