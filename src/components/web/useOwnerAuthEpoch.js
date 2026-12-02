import { useEffect, useRef, useState } from 'react'

// Auth events can precede React's session render. The shared generation lets
// an in-flight owner check reject an answer from the preceding session state.
export default function useOwnerAuthEpoch(auth, active) {
  const [epoch, setEpoch] = useState(0)
  const generation = useRef(0)
  useEffect(() => {
    if (!active) return undefined
    const { data: { subscription } } = auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT' || event === 'TOKEN_REFRESHED') generation.current += 1
      if (event === 'SIGNED_OUT') setEpoch(value => value + 1)
    })
    return () => subscription.unsubscribe()
  }, [auth, active])
  return { epoch, generation }
}
