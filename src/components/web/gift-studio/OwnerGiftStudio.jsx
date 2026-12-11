import { useLayoutEffect, useRef, useState } from 'react'
import GiftStudio from './GiftStudio.jsx'
import { createGiftStudioGateway } from './giftStudioGateway.js'

// Only mount after the existing Admin Panel has loaded an authorized gifts
// response with the exact capability. Never infer it from a role or query param.
export default function OwnerGiftStudio({capability, lease, ensureCurrent, onLock}) {
  if (capability !== 'private-qa-v1') return null
  return <PrivateStudio lease={lease} ensureCurrent={ensureCurrent} onLock={onLock}/>
}

function PrivateStudio({lease, ensureCurrent, onLock}) {
  const [gateway, setGateway] = useState(null)
  const lockRef = useRef(onLock)
  useLayoutEffect(() => {lockRef.current = onLock}, [onLock])
  useLayoutEffect(() => {
    const next = createGiftStudioGateway({isCurrent:() => ensureCurrent(lease), lock:() => lockRef.current()})
    setGateway(next)
    return () => next.dispose()
  }, [lease,ensureCurrent])
  return gateway ? <GiftStudio gateway={gateway}/> : null
}
