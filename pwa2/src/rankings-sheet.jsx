import React, { useEffect, useRef, useState } from 'react';
import { rankingCountdown, nextRankingReset } from './rankings.mjs';
import './rankings.css';

const periods=[['daily','Daily'],['weekly','Weekly']];
const categories=[['creators','Creators'],['pulse','Pulse'],['taps','Taps']];
function RankAvatar({ entry }) {
  const [failed,setFailed]=useState(false);
  return <span className="rank-avatar">{entry.avatar&&!failed?<img src={entry.avatar} alt="" onError={()=>setFailed(true)}/>:entry.name.slice(0,1).toUpperCase()}</span>;
}
function RankEntry({ entry, category }) {
  const unit=category==='pulse'?'coins sent':category==='creators'?'live taps':'taps';
  return <article className={'rank-entry rank-position-'+Math.min(entry.rank,4)}>
    <span className="rank-number">#{entry.rank}</span><RankAvatar entry={entry}/>
    <span className="rank-identity"><strong>{entry.name}</strong>{entry.username&&<small>@{entry.username}</small>}</span>
    <strong className="rank-score">{BigInt(entry.score).toLocaleString()} <small>{unit}</small></strong>
  </article>;
}
export function RankingsSheet({ data, onClose }) {
  const dialog=useRef(null);
  const [period,setPeriod]=useState('daily');
  const [category,setCategory]=useState('creators');
  const [now,setNow]=useState(()=>new Date());
  const [revision,setRevision]=useState(0);
  const [state,setState]=useState(null);
  const reset=nextRankingReset(period,now);
  const key=category+':'+period+':'+reset+':'+revision;
  useEffect(()=>{
    const el=dialog.current;
    if(!el.open)el.showModal();
    return ()=>{if(el.open)el.close();};
  },[]);
  useEffect(()=>{
    const tick=()=>setNow(new Date());
    const timer=setInterval(tick,1000);
    document.addEventListener('visibilitychange',tick);
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',tick);};
  },[]);
  useEffect(()=>{
    const controller=new AbortController();
    data.rankings(category,period,controller.signal).then(rows=>{
      if(!controller.signal.aborted)setState({key,rows});
    },()=>{
      if(!controller.signal.aborted)setState({key,error:true});
    });
    return ()=>controller.abort();
  },[data,category,period,key]);
  const countdown=rankingCountdown(period,now);
  const time=[countdown.hours,countdown.minutes,countdown.seconds].map(n=>String(n).padStart(2,'0')).join(':');
  const current=state?.key===key?state:null;
  const tabs=(items,value,select,label)=><div className="rank-tabs" role="group" aria-label={label}>{items.map(([id,name])=><button key={id} type="button" aria-pressed={id===value} onClick={()=>select(id)}>{name}</button>)}</div>;
  return <dialog ref={dialog} className="rank-sheet" aria-labelledby="rank-title" onCancel={event=>{event.preventDefault();onClose();}}>
    <header className="rank-heading"><h2 id="rank-title">Ranks</h2><button type="button" aria-label="Close rankings" onClick={onClose}>×</button></header>
    {tabs(periods,period,setPeriod,'Ranking period')}
    {tabs(categories,category,setCategory,'Ranking category')}
    <p className="rank-countdown">Resets in {countdown.days?countdown.days+'d ':''}<span>{time}</span></p>
    <div className="rank-results" aria-label="Ranking results">
      {!current?<p role="status">Loading rankings…</p>:current.error?<div role="alert"><p>Rankings could not refresh.</p><button type="button" onClick={()=>setRevision(n=>n+1)}>Retry</button></div>:!current.rows.length?<p>No ranking activity in this period yet.</p>:<>
        {current.rows.filter(entry=>entry.rank===1).map(entry=><RankEntry key={entry.id} entry={entry} category={category}/>)}
        <div className="rank-runners">{current.rows.filter(entry=>entry.rank===2||entry.rank===3).map(entry=><RankEntry key={entry.id} entry={entry} category={category}/>)}</div>
        {current.rows.filter(entry=>entry.rank>3).map(entry=><RankEntry key={entry.id} entry={entry} category={category}/>)}
      </>}
    </div>
  </dialog>;
}
