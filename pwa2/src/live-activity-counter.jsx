import React,{useEffect,useRef,useState} from 'react';
import {LiveActivityRoster} from './live-activity-roster.jsx';

export function formatLiveCount(count){
  return Number.isSafeInteger(count)&&count>=0?count:'—';
}
export function HumanSymbol(){
  return <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" data-symbol="human"><circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2Z"/></svg>;
}
export function LiveActivityCounter({count,taps,data,roomId,ids=[]}){
  const [page,setPage]=useState(null);
  const dialog=useRef(null),trigger=useRef(null);
  function open(next,event){trigger.current=event.currentTarget;setPage(next);}
  function close(){setPage(null);trigger.current?.focus();}
  useEffect(()=>{
    if(page)dialog.current?.querySelector('[data-close-panel]')?.focus();
  },[page]);
  return <>
    <div className="fv-live-count fv-live-split" aria-label="Live activity counters">
      <button type="button" aria-label="FameTaps" aria-haspopup="dialog" aria-expanded={page==='taps'} onClick={event=>open('taps',event)}><span aria-hidden="true" className="fv-tap-symbol">F</span><span>{formatLiveCount(taps)}</span></button>
      <span className="fv-live-count-divider" aria-hidden="true"/>
      <button type="button" aria-label="Viewers" aria-haspopup="dialog" aria-expanded={page==='viewers'} onClick={event=>open('viewers',event)}><HumanSymbol/><span>{formatLiveCount(count)}</span></button>
    </div>
    {page&&<div className="fv-live-activity-overlay" onClick={close}>
      <section ref={dialog} role="dialog" aria-label="Live activity" className="fv-live-activity-panel" onClick={event=>event.stopPropagation()} onKeyDown={event=>{if(event.key==='Escape'){event.stopPropagation();close();}}}>
        <div className="fv-live-activity-heading"><strong>Live activity</strong><button type="button" data-close-panel aria-label="Close live activity" onClick={close}>×</button></div>
        <nav aria-label="Live activity pages">
          <button type="button" aria-pressed={page==='taps'} onClick={()=>setPage('taps')}>FameTaps</button>
          <button type="button" aria-pressed={page==='viewers'} onClick={()=>setPage('viewers')}>Viewers</button>
        </nav>
        <div className="fv-live-activity-value" aria-live="polite"><span>{page==='taps'?'Total FameTaps':'Current viewers'}</span><strong>{formatLiveCount(page==='taps'?taps:count)}</strong></div>
        {data&&roomId&&<LiveActivityRoster key={roomId} data={data} roomId={roomId} ids={ids} page={page}/>}
      </section>
    </div>}
  </>;
}
