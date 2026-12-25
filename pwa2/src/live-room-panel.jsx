import React,{useEffect,useRef} from 'react';
import './live-room-panel.css';

// Presence can be a partial roster. Stream's aggregate remains the count.
// Only show names supplied for this session, never user IDs or demo rows.
function watching(participants,hostId){
  const viewers=new Map();
  for(const p of participants){
    if(!p.userId||p.userId===hostId||p.isAnonymous||typeof p.name!=='string'||!p.name.trim())continue;
    viewers.set(p.userId,p.name);
  }
  return [...viewers];
}

export function LiveRoomPanel({mode,change,participants,hostId,supporters,count,taps}){
  const dialog=useRef(null);
  const close=()=>change(null);
  const gifts=mode==='supporters';
  const viewers=watching(participants,hostId);
  useEffect(()=>{
    const node=dialog.current;
    if(!node.open)node.showModal();
    return ()=>{if(node.open)node.close();};
  },[]);
  return <dialog ref={dialog} className="fv-room-panel" aria-labelledby="room-panel-title"
    onCancel={event=>{event.preventDefault();close();}}
    onClick={event=>{if(event.target===dialog.current&&event.clientY<event.target.getBoundingClientRect().top)close();}}>
    <header><h2 id="room-panel-title">{gifts?'Supporters':'Live activity'}</h2>
      <button type="button" aria-label="Close panel" onClick={close}>×</button>
    </header>
    {gifts?<ol>{supporters.map(p=><li key={p.id}>
      <span>{p.name||'Supporter'}</span><b>{p.coins.toLocaleString()} {p.coins===1?'coin':'coins'}</b>
    </li>)}</ol>:<>
      <div role="group" aria-label="Live activity views">
        <button type="button" aria-pressed={mode==='taps'} onClick={()=>change('taps')}>Taps</button>
        <button type="button" aria-pressed={mode==='viewers'} onClick={()=>change('viewers')}>In the live</button>
      </div>
      {mode==='taps'?<h3>{taps.toLocaleString()} {taps===1?'tap':'taps'}</h3>:<>
        <h3>{count.toLocaleString()} {count===1?'viewer':'viewers'}</h3>
        <ul>{viewers.map(([id,name])=><li key={id}><span>{name}</span><small>Watching</small></li>)}</ul>
      </>}
    </>}
  </dialog>;
}
