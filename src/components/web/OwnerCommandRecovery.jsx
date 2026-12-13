import {useEffect,useRef,useState} from 'react'
import {forgetOwnerCommand,pendingOwnerCommands} from '../../services/ownerPendingCommand.js'
import {isOwnerUuid} from '../../services/ownerCommandReceipt.js'

export default function OwnerCommandRecovery({actorId,token,isCurrent,onLock}) {
  const [message,setMessage]=useState('')
  const [busy,setBusy]=useState(false)
  const request=useRef(null)
  useEffect(()=>()=>{request.current?.abort();request.current=null},[actorId,token])
  const reconcile=async()=>{
    if(request.current || !isCurrent()) return
    const controller=new AbortController()
    request.current=controller
    setBusy(true)
    setMessage('')
    try {
      const pending=pendingOwnerCommands(actorId)
      const results=[]
      for(const entry of pending) {
        if(request.current!==controller || !isCurrent()) return
        const response=await fetch('/api/owner/console',{method:'POST',credentials:'same-origin',cache:'no-store',
          signal:controller.signal,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
          body:JSON.stringify({action:'command_status',idempotencyKey:entry.key})})
        if(request.current!==controller || !isCurrent()) return
        if([401,403].includes(response.status)){onLock();return}
        const data=await response.json()
        if(request.current!==controller || !isCurrent()) return
        if(response.ok && data.authorized===true && data.applied===true && data.recorded===true &&
            !data.error && data.actorId===actorId && data.idempotencyKey===entry.key && isOwnerUuid(data.auditId)){
          results.push(data.operation+' recorded under audit ID '+data.auditId)
          await forgetOwnerCommand(entry)
        } else results.push('No committed receipt confirmed for '+entry.key)
      }
      if(request.current===controller && isCurrent()) setMessage(results.join('. ') || 'No pending commands on this browser.')
    } catch {
      if(request.current===controller && isCurrent()) setMessage('Could not check all command receipts.')
    } finally {
      if(request.current===controller){request.current=null;setBusy(false)}
    }
  }
  return <div><button type="button" disabled={busy} onClick={reconcile}>Check pending command receipts</button>
    {message && <p role="status">{message}</p>}</div>
}
