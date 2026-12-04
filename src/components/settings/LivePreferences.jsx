import { useEffect, useState } from 'react'
import { loadCreatorLiveDraft, saveCreatorLiveDraft } from '../../services/live/creatorStudioBackend.js'
import { supabase } from '../../services/supabase.js'

export const TITLE_LIMIT = 80
export const GOAL_LIMIT = 60

async function sameAccount(userId) {
  const { data, error } = await supabase.auth.getSession()
  return !error && !!userId && data.session?.user?.id === userId
}

export default function LivePreferences({ userId, onBack, onSaved }) {
  const [draft, setDraft] = useState(null), [form, setForm] = useState({ title: '', goal: '' })
  const [status, setStatus] = useState('loading'), [message, setMessage] = useState(''), [retry, setRetry] = useState(0)
  useEffect(() => {
    let active = true
    setStatus('loading'); setMessage('')
    ;(async () => {
      if (!(await sameAccount(userId))) throw new Error('session')
      const { draft: row, error } = await loadCreatorLiveDraft(userId)
      if (error || !row) throw error || new Error('load')
      return row
    })().then((row) => { if (active) { setDraft(row); setForm({ title: row.title, goal: row.goal }); setStatus('ready') } })
      .catch(() => { if (active) setStatus('error') })
    return () => { active = false }
  }, [userId, retry])

  const title = form.title.trim(), goal = form.goal.trim()
  const tooLong = title.length > TITLE_LIMIT || goal.length > GOAL_LIMIT
  const changed = !!draft && (title !== draft.title || goal !== draft.goal)
  async function save(event) {
    event.preventDefault()
    if (status === 'saving' || tooLong || !changed) return
    setStatus('saving'); setMessage('')
    try {
      if (!(await sameAccount(userId))) throw new Error('session')
      const { draft: saved, error } = await saveCreatorLiveDraft({ userId, title, goal, wishlistGiftIds: draft.wishlistGiftIds })
      if (error || !saved || saved.title !== title || saved.goal !== goal) throw error || new Error('verify')
      setDraft(saved); setForm({ title: saved.title, goal: saved.goal }); onSaved?.(userId, saved); setMessage('Live draft saved.')
    } catch { setMessage('Could not save your live draft. Try again.') } finally { setStatus('ready') }
  }

  return (
    <section className="panel full-panel account-panel">
      <button className="account-back" onClick={onBack}>← Settings</button>
      <span className="eyebrow">LIVE PREFERENCES</span>
      <h2>Live preferences</h2>
      <p className="settings-detail-copy">Save the title and goal for your next Live setup. They are stored on your Fameverse account.</p>
      {status === 'loading' && <p role="status">Loading your live draft…</p>}
      {status === 'error' && <p role="alert">Could not load your live draft. <button type="button" onClick={() => setRetry((n) => n + 1)}>Try again</button></p>}
      {draft && status !== 'error' && <form className="settings-info-card fv-live-prefs-form" onSubmit={save}>
        <label><b>Live title</b>
          <input value={form.title} maxLength={TITLE_LIMIT + 20} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} placeholder="What is your Live about?" />
        </label>
        <small>{title.length}/{TITLE_LIMIT}{title.length > TITLE_LIMIT && ' · Shorten your live title.'}</small>
        <label><b>Live goal · Optional</b>
          <input value={form.goal} maxLength={GOAL_LIMIT + 20} onChange={(e) => setForm((f) => ({ ...f, goal: e.target.value }))} />
        </label>
        <small>{goal.length}/{GOAL_LIMIT}{goal.length > GOAL_LIMIT && ' · Shorten your live goal.'}</small>
        <button type="submit" className="settings-row" disabled={status === 'saving' || tooLong || !changed}><span><b>{status === 'saving' ? 'Saving…' : 'Save live draft'}</b></span></button>
        {message && <p role="status">{message}</p>}
      </form>}
    </section>
  )
}
