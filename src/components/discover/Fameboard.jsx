import {useEffect,useRef,useState} from 'react'
import {nextResetUtc,remainingTime} from './fameboardClock.js'

const kinds={supporters:'Supporters',pulse:'Pulse',creators:'Creators'}
const periods={'24h':'Daily','7d':'Weekly'}
const scores={supporters:'coins sent',pulse:'Fame taps',creators:'live taps'}
const secondary={supporters:'gifts',pulse:'total taps'}
function compact(value){
  const n=Number(value)
  if(n<1000)return String(value)
  const unit=n>=1e6?1e6:1000, scaled=n/unit
  return scaled.toFixed(scaled>=10?0:1)+(unit===1e6?'M':'K')
}
export function BoardIcon(){return <svg aria-hidden="true" viewBox="0 0 24 24" width="21" height="21" fill="currentColor"><rect x="3" y="12" width="5" height="9" rx="1"/><rect x="9.5" y="3" width="5" height="18" rx="1"/><rect x="16" y="8" width="5" height="13" rx="1"/></svg>}
function Entry({row,kind}){
  const name=row.display_name||row.username||'Fameverse Creator'
  return <article className={'fb-entry fb-pos-'+row.rank_position}>
    {row.avatar_url?<img src={row.avatar_url} alt=""/>:<span className="fb-avatar">{name.trim().charAt(0)}</span>}
    <div><small>{row.rank_position===1?'FRONT OF THE WAVE · #1':'#'+row.rank_position}</small><strong>{name}</strong>{row.username&&<span>@{row.username}</span>}
    <b>{compact(row.score)} {scores[kind]}</b>{secondary[kind]&&<span>{compact(row.secondary)} {secondary[kind]}</span>}</div>
  </article>
}
export default function Fameboard({load,onClose,embedded=false,signInUrl}){
  const [kind,setKind]=useState('supporters'),[period,setPeriod]=useState('24h'),[retry,setRetry]=useState(0)
  const [result,setResult]=useState({key:'',rows:[],error:false})
  const [now,setNow]=useState(Date.now)
  const reset=nextResetUtc(period,now), key=[kind,period,reset,retry].join(':'), loading=result.key!==key
  useEffect(()=>{
    const tick=()=>setNow(Date.now())
    const interval=setInterval(tick,1000)
    window.addEventListener('pageshow',tick);document.addEventListener('visibilitychange',tick)
    return ()=>{clearInterval(interval);window.removeEventListener('pageshow',tick);document.removeEventListener('visibilitychange',tick)}
  },[])
  const dialog=useRef(null),touch=useRef(null)
  useEffect(()=>{
    const node=dialog.current
    if(!embedded)node.showModal()
    return ()=>{if(!embedded)node.close()}
  },[embedded])
  useEffect(()=>{
    const controller=new AbortController()
    load(kind,period,controller.signal).then(rows=>{if(!controller.signal.aborted)setResult({key,rows,error:false})})
      .catch(()=>{if(!controller.signal.aborted)setResult({key,rows:[],error:true})})
    return ()=>controller.abort()
  },[kind,period,key,load])
  const Tag=embedded?'div':'dialog'
  return <Tag ref={dialog} className={'fb-overlay'+(embedded?' embedded':'')} role="dialog" aria-modal="true" aria-label="Fameboard" onCancel={onClose} onClick={e=>{if(e.target===e.currentTarget)onClose()}}>
    <section className="fb-sheet"><div className="fb-grip" onTouchStart={e=>{touch.current=e.touches[0].clientY}} onTouchEnd={e=>{if(touch.current!==null&&e.changedTouches[0].clientY-touch.current>55)onClose();touch.current=null}}><i/></div>
      <header><span className="fb-mark"><BoardIcon/></span><div><h2>Fameboard</h2><p>See who is moving Fameverse right now.</p></div><button autoFocus onClick={onClose} aria-label="Close Fameboard">×</button></header>
      {[{set:setPeriod,options:periods,active:period,name:'Period'},{set:setKind,options:kinds,active:kind,name:'Category'}].map(group=><div key={group.name} className={'fb-options fb-'+group.name} role="group" aria-label={group.name}>
        {Object.entries(group.options).map(([v,label])=><button key={v} disabled={loading} aria-pressed={group.active===v} onClick={()=>group.set(v)}>{label}</button>)}
      </div>)}
      <small className="fb-reset">{period==='24h'?'Daily reset · 00:00 UTC':'Weekly reset · Sunday 00:00 UTC'}<br/><time role="timer" aria-label="Time until ranking reset" dateTime={new Date(reset).toISOString()}>Resets in {remainingTime(reset,now)}</time></small>
      <div className="fb-content" key={key} aria-busy={loading}>
        {loading?<p role="status">Loading Fameboard…</p>:result.error?<div className="fb-status">{signInUrl?<><p>Sign in to Fameverse to see the live rankings.</p><a href={signInUrl} target="_blank" rel="noreferrer">Open signed-in Fameboard</a></>:<><p>Fameboard could not refresh right now.</p><button onClick={()=>setRetry(n=>n+1)}>Retry</button></>}</div>:!result.rows.length?<p className="fb-status">No Fameboard activity in this window yet.</p>:<>
        <Entry row={result.rows[0]} kind={kind}/><div className="fb-runners">{result.rows.slice(1,3).map(r=><Entry key={r.user_id} row={r} kind={kind}/>)}</div>
        {result.rows.length>3&&<h3>THE BOARD</h3>}{result.rows.slice(3).map(r=><Entry key={r.user_id} row={r} kind={kind}/>)}</>}
      </div>
    </section>
  </Tag>
}
