import React,{useEffect,useState,useRef} from 'react';
export function PrivateConnections({data,id,kind,onClose}){
  const [state,setState]=useState({profiles:[],next:0,loading:true,error:false});
  const request=useRef(null);
  async function load(offset,replace=false){
    if(offset===null)return;
    request.current?.abort();
    const controller=new AbortController();request.current=controller;
    setState(previous=>({...previous,loading:true,error:false}));
    try{
      const result=await data.ownConnections(id,kind,offset,controller.signal);
      if(!controller.signal.aborted)setState(previous=>({profiles:replace?result.profiles:[...previous.profiles,...result.profiles.filter(p=>!previous.profiles.some(old=>old.id===p.id))],next:result.next,loading:false,error:false}));
    }catch{if(!controller.signal.aborted)setState(previous=>({...previous,loading:false,error:true,next:offset}));}
  }
  useEffect(()=>{void load(0,true);return()=>request.current?.abort();},[data,id,kind]);
  return <section className="fv-private-connections" role="dialog" aria-label={kind==='following'?'Following':'Followers'}>
    <header><h2>{kind==='following'?'Following':'Followers'}</h2><button type="button" onClick={onClose} aria-label="Close connections">×</button></header>
    {state.profiles.map(p=><div key={p.id} className="fv-private-connection">{p.avatar&&<img src={p.avatar} alt=""/>}<span><strong>{p.name}</strong><small>{p.username?'@'+p.username:''}</small></span></div>)}
    {state.loading&&<p role="status">Loading…</p>}
    {state.error&&<p role="alert">Could not load connections.</p>}
    {!state.loading&&!state.error&&!state.profiles.length&&<p>No connections yet.</p>}
    {!state.loading&&state.next!==null&&<button type="button" onClick={()=>load(state.next,state.next===0)}>{state.error?'Retry':'Load more'}</button>}
  </section>;
}
