import React,{useRef,useState} from 'react';

// Presentation only: independent, real counts; no inferred values or fabricated lists.
function HumanIcon(){
  return <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2z"/></svg>;
}
function displayCount(value){return Number.isSafeInteger(value)&&value>=0?value:'—';}

export function LiveHeader({host,count,taps,follow,onExit,exitLabel,exitDisabled=false,viewer=false}){
  const name=typeof host?.name==='string'&&host.name.trim()?host.name:'Creator';
  const [page,setPage]=useState('taps');
  const panel=useRef(null),trigger=useRef(null);
  function openPage(next,event){
    trigger.current=event.currentTarget;setPage(next);
    panel.current?.showModal();
  }
  const viewers=displayCount(count),fameTaps=displayCount(taps);
  return <>
    <header className="fv-live-header">
      <div className="fv-live-identity">
        <span className="fv-live-avatar">{host?.avatar?<img src={host.avatar} alt=""/>:name.trim().slice(0,1).toUpperCase()}</span>
        <div className="fv-live-identity-copy">
          <strong title={name}>{name}</strong>
          <span className="fv-live-hearts" aria-label="Hearts">♥ {fameTaps}</span>
        </div>
        {follow&&follow.following!==null&&<button type="button" className="fv-live-follow" disabled={follow.busy} onClick={follow.toggle}>{follow.following?'Following':'Follow'}</button>}
      </div>
      {viewer?<div className="fv-live-count fv-live-split">
        <button type="button" aria-label="Open FameTaps" aria-haspopup="dialog" onClick={event=>openPage('taps',event)}><b aria-hidden="true">F</b><span aria-label="FameTaps">{fameTaps}</span></button>
        <span className="fv-live-counter-divider" aria-hidden="true"/>
        <button type="button" aria-label="Open viewer count" aria-haspopup="dialog" onClick={event=>openPage('viewers',event)}><HumanIcon/><span className="fv-live-count-value" aria-label="Viewers">{viewers}</span></button>
      </div>:<span className="fv-live-count"><HumanIcon/><span className="fv-live-count-value" aria-label="Viewers">{viewers}</span></span>}
      <button type="button" className="fv-live-exit" aria-label={exitLabel} disabled={exitDisabled} onClick={onExit}>×</button>
    </header>
    {viewer&&<dialog ref={panel} className="fv-live-counter-panel" aria-label="Live activity" onClose={()=>trigger.current?.focus()}>
      <header><strong>Live activity</strong><button type="button" aria-label="Close live activity" onClick={()=>panel.current?.close()}>×</button></header>
      <div className="fv-live-counter-pages" role="group" aria-label="Live activity pages">
        <button type="button" aria-pressed={page==='taps'} onClick={()=>setPage('taps')}>FameTaps</button>
        <button type="button" aria-pressed={page==='viewers'} onClick={()=>setPage('viewers')}>Viewers</button>
      </div>
      <section aria-label={page==='taps'?'Total FameTaps':'Current viewers'}><span>{page==='taps'?'FameTaps':'Viewers'}</span><strong>{page==='taps'?fameTaps:viewers}</strong></section>
    </dialog>}
  </>;
}
