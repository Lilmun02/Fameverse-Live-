import React from 'react';
import {LiveActivityCounter,HumanSymbol,formatLiveCount} from './live-activity-counter.jsx';

// Presentation only: the caller supplies the real profile, counts and actions.
export function LiveHeader({host,count,taps,follow,onExit,exitLabel,exitDisabled=false,viewer=false,data,roomId,ids}){
  const name=typeof host?.name==='string'&&host.name.trim()?host.name:'Creator';
  return <>
    <header className="fv-live-header">
      <div className="fv-live-identity">
        <span className="fv-live-avatar">{host?.avatar?<img src={host.avatar} alt=""/>:name.trim().slice(0,1).toUpperCase()}</span>
        <div className="fv-live-identity-copy">
          <strong title={name}>{name}</strong>
          <span className="fv-live-hearts" aria-label="Hearts">♥ {taps??'—'}</span>
        </div>
        {follow&&follow.following!==null&&<button type="button" className="fv-live-follow" disabled={follow.busy} onClick={follow.toggle}>{follow.following?'Following':'Follow'}</button>}
      </div>
      {viewer?<LiveActivityCounter count={count} taps={taps} data={data} roomId={roomId} ids={ids}/>:<span className="fv-live-count" aria-label="Viewers"><HumanSymbol/><span className="fv-live-count-value">{formatLiveCount(count)}</span></span>}
      <button type="button" className="fv-live-exit" aria-label={exitLabel} disabled={exitDisabled} onClick={onExit}>×</button>
    </header>
  </>;
}
