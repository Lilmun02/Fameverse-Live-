import { useEffect, useRef, useState } from 'react'

const keyFor = session => session?.user?.id && session?.access_token ?
  `${session.user.id}:${session.access_token}` : null
const userFor = key => key?.split(':', 1)[0] || null

// Auth events precede React's session render. Compare each event to the last
// event (or committed account before the first event), not merely the final
// React render: an intervening identity change must never be undone by batching.
export default function useOwnerAuthEpoch(auth, active) {
  const [state, setState] = useState({ epoch: 0, revision: 0 })
  const generation = useRef(0)
  useEffect(() => {
    if (!active) {
      delete generation.expectedSessionKey
      delete generation.committedSessionKey
      return undefined
    }
    const { data: { subscription } } = auth.onAuthStateChange((event, session) => {
      const key = keyFor(session)
      const previous = generation.expectedSessionKey === undefined ?
        generation.committedSessionKey : generation.expectedSessionKey
      const changed = previous !== undefined && key !== previous
      const identityChanged = changed && userFor(key) !== userFor(previous)
      const mustLock = event === 'SIGNED_OUT' || event === 'PASSWORD_RECOVERY' || identityChanged
      // Repeated INITIAL_SESSION/SIGNED_IN notifications for the same session
      // are common. Refresh and user/MFA updates still require a fresh check.
      const mustRecheck = event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED' ||
        event === 'MFA_CHALLENGE_VERIFIED' || changed
      generation.expectedSessionKey = key
      if (mustLock || mustRecheck) {
        generation.current += 1
        setState(value => ({ epoch: value.epoch + (mustLock ? 1 : 0), revision: value.revision + 1 }))
      }
    })
    // Do not erase the event snapshot in StrictMode's setup/cleanup cycle.
    return () => subscription.unsubscribe()
  }, [auth, active])
  return { epoch: state.epoch, generation }
}
