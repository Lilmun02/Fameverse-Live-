import React from 'react';

// Presentation only: the caller supplies the real profile, counts and actions.
export function LiveHeader({host,count,taps,follow,onProfile,onExit,exitLabel,exitDisabled=false}){
  const name=typeof host?.name==='string'&&host.name.trim()?host.name:'Creator';
  const tapValue=Number.isSafeInteger(taps)&&taps>=0?taps:'—';
  return <>
    <header className="fv-live-header">
      <div className="fv-live-identity">
        <button type="button" className="fv-live-identity-main" aria-label="Open creator profile" onClick={onProfile}><span className="fv-live-avatar">{host?.avatar?<img src={host.avatar} alt=""/>:name.trim().slice(0,1).toUpperCase()}</span>
        <div className="fv-live-identity-copy">
          <strong title={name}>{name}</strong>
          <span className="fv-live-hearts" aria-label="Hearts">♥ {tapValue}</span>
        </div></button>
        {follow&&follow.following!==null&&<button type="button" className="fv-live-follow" disabled={follow.busy} onClick={follow.toggle}>{follow.following?'Following':'Follow'}</button>}
      </div>
      <span className="fv-live-count" aria-label="Viewers"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg><span className="fv-live-count-value">{Number.isSafeInteger(count)&&count>=0?count:'—'}</span></span>
      <span className="fv-live-taps" aria-label="FameTaps"><b aria-hidden="true">F</b><span className="fv-live-count-value">{tapValue}</span></span>
      <button type="button" className="fv-live-exit" aria-label={exitLabel} disabled={exitDisabled} onClick={onExit}>×</button>
    </header>
  </>;
}
