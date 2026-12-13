import React, { useLayoutEffect } from 'react'
import { createRoot } from 'react-dom/client'
import WebHeader from '../../src/components/web/WebHeader.jsx'
import { supabase } from '../../src/services/supabase.js'

const owner='11111111-1111-4111-8111-111111111111'
let account = {
  authReady:true,
  session:{user:{id:owner,email:'owner@example.test'},access_token:'fixture.owner.token'},
  profile:{id:owner,account_role:'owner',display_name:'Fixture owner'},
  signOut:async()=>{},
}
const listeners=new Set()
supabase.auth.onAuthStateChange=listener=>{
  listeners.add(listener)
  return {data:{subscription:{unsubscribe:()=>listeners.delete(listener)}}}
}
const requests=[],reads=[]
const realFetch=window.fetch.bind(window)
let deferNext=false,resolveDeferred
window.menuDeferredStarted=false
window.deferNextMenuAccess=()=>{deferNext=true}
window.resolveDeferredMenuAccess=()=>resolveDeferred(new Response(
  JSON.stringify({authorized:true,mode:'owner-access'}),
  {status:200,headers:{'Content-Type':'application/json'}}))
window.fetch=(...args)=>{
  if(args[0]!=='/api/owner/control') return realFetch(...args)
  const raw=deferNext ? new Promise(resolve=>{deferNext=false;window.menuDeferredStarted=true;resolveDeferred=resolve}) : realFetch(...args)
  const entry={promise:null,reads:[]}
  const wrapped=raw.then(response=>{
    const json=response.json.bind(response)
    response.json=(...jsonArgs)=>{const result=json(...jsonArgs);reads.push(result);entry.reads.push(result);return result}
    return response
  })
  entry.promise=wrapped
  requests.push(entry)
  return wrapped
}
const frames=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
window.awaitMenuFetchProcessing=async(withFrames=true)=>{
  await Promise.allSettled(requests.map(entry=>entry.promise))
  await Promise.allSettled(reads)
  if(withFrames) await frames()
}
window.awaitMenuFetchAt=async index=>{
  await Promise.allSettled([requests[index].promise])
  await Promise.allSettled(requests[index].reads)
  await frames()
}
window.menuJsonReadCount=()=>reads.length
window.menuOwnerInsertions=0
new MutationObserver(records=>{
  for(const record of records) for(const node of record.addedNodes){
    if(node.nodeType===Node.ELEMENT_NODE && (node.matches('a[href="/?continue=admin"]') || node.querySelector('a[href="/?continue=admin"]'))) window.menuOwnerInsertions++
  }
}).observe(document.getElementById('root'),{childList:true,subtree:true})
window.menuTestToggles=0
document.addEventListener('toggle',event=>{
  if(event.target.matches?.('details.fv-platform-account')) window.menuTestToggles++
},true)
function Fixture({account:current}) {
  useLayoutEffect(()=>{
    window.menuTestCommitted={userId:current.session?.user?.id || null,
      profileId:current.profile?.id || null,role:current.profile?.account_role || null}
  },[current])
  return <WebHeader account={current} onSignIn={()=>{}}/>
}
const root=createRoot(document.getElementById('root'))
const render=()=>root.render(<React.StrictMode><Fixture account={account}/></React.StrictMode>)
let savedProfile
window.setMenuTestAccount=(session,profile)=>{account={...account,session,profile};render()}
window.saveMenuTestProfile=()=>{savedProfile=account.profile}
window.setMenuTestProfile=profile=>{account={...account,profile};render()}
window.restoreMenuTestProfile=()=>{account={...account,profile:savedProfile};render()}
window.emitMenuTestAuthEvent=event=>{for(const listener of listeners) listener(event,null)}
render()
