import React,{useState} from 'react';
import {RankingsSheet} from './rankings-sheet.jsx';
import {LiveRoomPanel} from './live-room-panel.jsx';

// Presentation only: the caller supplies the real profile, counts and actions.
export function LiveHeader({host,count,taps,data,participants=[],supporters=[],follow,onProfile,onExit,exitLabel,exitDisabled=false}){
  const [panel,setPanel]=useState(null);
  const viewers=Number.isSafeInteger(count)&&count>=0?count:'—';
  const name=typeof host?.name==='string'&&host.name.trim()?host.name:'Creator';
  const tapValue=Number.isSafeInteger(taps)&&taps>=0?taps:'—';
  return <>
    <div className="fv-live-top"><header className="fv-live-header">
      <div className="fv-live-identity">
        <button type="button" className="fv-live-identity-main" aria-label="Open creator profile" onClick={onProfile}><span className="fv-live-avatar">{host?.avatar?<img src={host.avatar} alt=""/>:name.trim().slice(0,1).toUpperCase()}</span>
        <div className="fv-live-identity-copy">
          <strong title={name}>{name}</strong>
          <span className="fv-live-hearts" aria-label="Hearts">♥ {tapValue}</span>
        </div></button>
        {follow&&follow.following!==null&&<button type="button" className="fv-live-follow" disabled={follow.busy} onClick={follow.toggle}>{follow.following?'Following':'Follow'}</button>}
      </div>
      {supporters.length>0&&<button type="button" className="fv-live-supporters" aria-label="Top supporters" onClick={()=>setPanel('supporters')}>
        {supporters.slice(0,3).map(p=><span key={p.id}>{p.avatar?<img src={p.avatar} alt=""/>:(p.name||'S')[0]}</span>)}
      </button>}
      <button type="button" className="fv-live-count" aria-label="Viewers" onClick={()=>setPanel('viewers')}><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="7.6" r="3.6"/><path d="M4.6 20a7.4 7.4 0 0 1 14.8 0z"/></svg><span className="fv-live-count-value">{viewers}</span></button>
      <button type="button" className="fv-live-taps" aria-label="FameTaps" onClick={()=>setPanel('taps')}><b aria-hidden="true">F</b><span className="fv-live-count-value">{tapValue}</span></button>
      <button type="button" className="fv-live-exit" aria-label={exitLabel} disabled={exitDisabled} onClick={onExit}>×</button>
    </header>
    <button type="button" className="fv-rank-trigger" aria-label="Open Ranks" onClick={()=>setPanel('ranks')}><span aria-hidden="true">🏆</span> Ranks</button></div>
    {panel==='ranks'?<RankingsSheet data={data} onClose={()=>setPanel(null)}/>:panel&&
      <LiveRoomPanel mode={panel} change={setPanel} participants={participants} hostId={host.id} supporters={supporters} count={viewers} taps={tapValue}/>}
  </>;
}
