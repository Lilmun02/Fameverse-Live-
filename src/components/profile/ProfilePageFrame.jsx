import { useEffect,useRef } from 'react'
import { createPortal } from 'react-dom'

// Keep the previous screen mounted, including the camera and its room connection.
export default function ProfilePageFrame({userId,onClose,children}){
  const frame=useRef(null), close=useRef(onClose)
  close.current=onClose
  useEffect(()=>{
    const root=document.getElementById('root'), trigger=document.activeElement,wasInert=root.inert
    root.inert=true
    frame.current?.focus()
    const receive=()=>close.current()
    const escape=e=>{if(e.key==='Escape')window.history.back()}
    if(window.history.state?.fvPublicProfile!==userId)
      window.history.pushState({...window.history.state,fvPublicProfile:userId},'','#profile/'+encodeURIComponent(userId))
    window.addEventListener('popstate',receive)
    window.addEventListener('keydown',escape)
    return ()=>{window.removeEventListener('popstate',receive);window.removeEventListener('keydown',escape);root.inert=wasInert;trigger?.focus?.({preventScroll:true})}
  },[userId])
  const back=()=>window.history.state?.fvPublicProfile===userId?window.history.back():onClose()
  return createPortal(<main className="fv-public-profile-page" tabIndex={-1} aria-label="Creator profile" ref={frame}>
    {children(<button type="button" onClick={back} aria-label="Back to previous screen">←</button>)}
  </main>,document.body)
}
