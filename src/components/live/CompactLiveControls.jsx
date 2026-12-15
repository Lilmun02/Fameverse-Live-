import {useEffect,useState} from 'react'
import {loadLiveViewerIdentityStats} from '../../services/live/viewerIdentityStats.js'

export function CompactRoseIcon(){return <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.9" r="3.5"/><path d="M12 3.4a5.5 5.5 0 0 1 5.5 5.3c0 2.9-3.5 4.5-5.5 9.9-2-5.4-5.5-7-5.5-9.9A5.5 5.5 0 0 1 12 3.4zM12 18.6V22"/></svg>}
export function CompactGiftIcon(){return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11h16v9H4zM2 7h20v4H2zM12 7v13M12 7C2 6 6 0 12 7c6-7 10-1 0 0"/></svg>}
export function CompactViewerIcon(){return <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="7.6" r="3.6"/><path d="M4.6 20a7.4 7.4 0 0 1 14.8 0z"/></svg>}
export function RankTrigger({onClick}){return <button type="button" className="fv-compact-ranks" aria-label="Open Ranks" onClick={onClick}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3h8v8a4 4 0 0 1-8 0zM8 5H4v3a4 4 0 0 0 4 4M16 5h4v3a4 4 0 0 1-4 4M12 15v5M8 20h8"/></svg>Ranks</button>}
export function LiveSupporters({roomId,viewers,onOpen}){
  const ids=JSON.stringify([...new Set((viewers||[]).map(v=>v?.userId).filter(Boolean))].sort().slice(0,200))
  const [result,setResult]=useState(null)
  useEffect(()=>{
    let active=true
    const load=async()=>{
      if(!roomId)return
      try{
        const rows=await loadLiveViewerIdentityStats(roomId,JSON.parse(ids))
        if(active)setResult({roomId,ids,rows:rows.filter(x=>x.roomGiftCount>0&&JSON.parse(ids).includes(x.userId)).sort((a,b)=>b.roomGiftCount-a.roomGiftCount||a.userId.localeCompare(b.userId)).slice(0,3)})
      }catch{if(active)setResult(null)}
    }
    void load()
    const timer=globalThis.setInterval(load,15000)
    return ()=>{active=false;globalThis.clearInterval(timer)}
  },[roomId,ids])
  const rows=result&&result.roomId===roomId&&result.ids===ids?result.rows:[]
  if(!rows.length)return null
  return <button type="button" className="fv-compact-supporters" aria-label="Top connected supporters by gift count, open viewers" onClick={onOpen}>{rows.map(row=>row.avatarUrl?<img key={row.userId} src={row.avatarUrl} alt=""/>:<span key={row.userId}>{row.displayName.charAt(0).toUpperCase()}</span>)}</button>
}
