import { useEffect, useRef } from 'react'
import { supabase } from '../../services/supabase.js'

const bindingName = '__Host-fv-site-session'

function sessionId(session) {
  try {
    const payload = session.access_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    return JSON.parse(atob(payload)).session_id
  } catch { return null }
}

export default function useAdminContinuation() {
  const epoch = useRef(0)
  const activeSession = useRef(null)
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      const id = event === 'PASSWORD_RECOVERY' || event === 'SIGNED_OUT' ? null : sessionId(session)
      if (id !== activeSession.current || !id) epoch.current++
      activeSession.current = id
      const binding = document.cookie.split(';').map(part => part.trim())
        .find(part => part.startsWith(bindingName + '='))
      if (binding && binding !== bindingName + '=' + id) {
        document.cookie = bindingName + '=; Path=/; Secure; SameSite=Strict; Max-Age=0'
      }
    })
    return () => { epoch.current++; subscription.unsubscribe() }
  }, [])

  return async session => {
    const id = sessionId(session)
    const generation = epoch.current
    if (!id || id !== activeSession.current) return false
    const response = await fetch('/api/owner/session', {
      method:'POST', credentials:'same-origin', cache:'no-store',
      headers:{Authorization:'Bearer ' + session.access_token},
    })
    if (!response.ok) return false
    const body = await response.json()
    if (body?.authorized !== true || body.sessionId !== id ||
        generation !== epoch.current || id !== activeSession.current) return false
    document.cookie = bindingName + '=' + id + '; Path=/; Secure; SameSite=Strict; Max-Age=300'
    window.location.replace('/admin')
    return true
  }
}
