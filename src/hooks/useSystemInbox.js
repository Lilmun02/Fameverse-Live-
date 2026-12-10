import { inboxAlertsEnabled } from '../services/inboxPreferences.js'
import { useCallback, useEffect, useRef, useState } from 'react'
import { loadAlertedIds, loadReadIds, loadSystemInbox, saveAlertedIds, saveReadIds } from '../services/systemInbox.js'

const ALERT_POLL_MS = 5 * 60 * 1000
export const browserAlertPermission = () => (typeof Notification === 'undefined' ? 'unsupported' : Notification.permission)

// Background alerts are optional; Inbox delivery never depends on browser permission.
function alertNew(userId, notices, firstLoad) {
  const alerted = loadAlertedIds(userId)
  const fresh = notices.filter((n) => !alerted.has(n.id))
  if (!fresh.length) return
  fresh.forEach((n) => alerted.add(n.id))
  saveAlertedIds(userId, alerted)
  if (firstLoad || !inboxAlertsEnabled(userId) || browserAlertPermission() !== 'granted' || !document.hidden) return
  const n = fresh[0]
  try { new Notification(n.title, { body: n.summary, tag: `fv-${n.id}` }) } catch { /* unsupported in this browser */ }
}

export function useSystemInbox(userId) {
  const [state, setState] = useState({ status: 'idle', notices: [], policy: null })
  const [readIds, setReadIds] = useState(() => new Set())
  const generation = useRef(0), loadedFor = useRef(null)

  const refresh = useCallback(async () => {
    if (!userId) return
    const run = ++generation.current
    const firstLoad = loadedFor.current !== userId
    setState((s) => ({ ...s, status: s.notices.length && !firstLoad ? s.status : 'loading' }))
    try {
      const result = await loadSystemInbox(userId)
      if (run !== generation.current) return
      loadedFor.current = userId
      alertNew(userId, result.notices, firstLoad)
      setState({ status: 'ready', ...result })
    } catch {
      if (run === generation.current) setState((s) => ({ ...s, status: 'error' }))
    }
  }, [userId])

  useEffect(() => {
    generation.current++
    loadedFor.current = null
    setReadIds(userId ? loadReadIds(userId) : new Set())
    setState({ status: 'idle', notices: [], policy: null })
    if (!userId) return undefined
    refresh()
    const onVisible = () => { if (!document.hidden) refresh() }
    document.addEventListener('visibilitychange', onVisible)
    const timer = window.setInterval(() => { if (browserAlertPermission() === 'granted' && inboxAlertsEnabled(userId)) refresh() }, ALERT_POLL_MS)
    return () => { document.removeEventListener('visibilitychange', onVisible); if (timer) window.clearInterval(timer) }
  }, [userId, refresh])

  const markRead = useCallback((ids) => {
    if (!userId) return
    setReadIds((prev) => {
      const next = new Set(prev); let changed = false
      for (const id of ids) if (!next.has(id)) { next.add(id); changed = true }
      if (!changed) return prev
      saveReadIds(userId, next)
      return next
    })
  }, [userId])

  const unreadCount = state.notices.filter((n) => !readIds.has(n.id)).length + (state.policy && state.policy.status !== 'unknown' ? 1 : 0)
  return { ...state, readIds, unreadCount, refresh, markRead, markAllRead: () => markRead(state.notices.map((n) => n.id)) }
}
