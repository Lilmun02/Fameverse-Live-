import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../../services/supabase.js'

// This is a visibility snapshot, not authorization for an owner operation.
// Every protected request still verifies the session, identity and network.
export default function useOwnerMenuAccess(account, menu) {
  const [authEpoch, setAuthEpoch] = useState(0)
  const generation = useRef(0)
  const [allowed, setAllowed] = useState(null)
  const userId = account.session?.user?.id
  const token = account.session?.access_token
  const profile = account.profile
  const profileId = account.profile?.id
  const role = account.profile?.account_role
  const eligible = Boolean(menu.open && menu.ready && menu.userId === userId && userId && token && profileId === userId && role === 'owner')
  const checkKey = useMemo(() => ({}), [eligible,userId,token,profile,menu.epoch,authEpoch])

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (['SIGNED_OUT','SIGNED_IN','TOKEN_REFRESHED','USER_UPDATED','PASSWORD_RECOVERY'].includes(event)) {
        generation.current += 1
        setAuthEpoch(value => value + 1)
      }
    })
    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!eligible) return undefined
    const controller = new AbortController()
    const currentGeneration = generation.current
    let active = true
    const timeout = window.setTimeout(() => controller.abort(), 10000)
    fetch('/api/owner/control', {
      method:'POST',credentials:'same-origin',cache:'no-store',signal:controller.signal,
      headers:{'Content-Type':'application/json',Authorization:'Bearer ' + token},
      body:JSON.stringify({action:'access'}),
    }).then(async response => {
      if (!response.ok || !/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type') || '')) return
      const data = await response.json()
      if (active && !controller.signal.aborted && generation.current === currentGeneration &&
          data?.authorized === true && data?.mode === 'owner-access' && !data?.error) {
        setAllowed({checkKey,currentGeneration})
      }
    }).catch(() => {}).finally(() => window.clearTimeout(timeout))
    return () => {active=false;window.clearTimeout(timeout);controller.abort()}
  }, [checkKey,eligible,token])

  return Boolean(eligible && allowed?.checkKey === checkKey && allowed?.currentGeneration === generation.current)
}
