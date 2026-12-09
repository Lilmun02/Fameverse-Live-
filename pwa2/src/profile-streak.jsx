import React,{useEffect,useState} from 'react';

// Record only an authenticated app start or return to foreground; no background timer.
export function useAppOpen(data){
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    let request=null,active=true;
    function record(){
      if(document.visibilityState!=='visible'||request)return;
      const controller=new AbortController();request=controller;
      data.recordAppOpen(controller.signal).then(()=>{
        if(active&&!controller.signal.aborted)setRevision(n=>n+1);
      },()=>{}).finally(()=>{if(request===controller)request=null;});
    }
    record();document.addEventListener('visibilitychange',record);
    return ()=>{active=false;request?.abort();document.removeEventListener('visibilitychange',record);};
  },[data]);
  return revision;
}
export function ProfileStreak({data,id,revision}){
  const [state,setState]=useState(null);
  useEffect(()=>{
    const controller=new AbortController();setState(null);
    data.profileStreak(id,controller.signal).then(value=>{
      if(!controller.signal.aborted)setState({id,...value});
    },()=>{});
    return ()=>controller.abort();
  },[data,id,revision]);
  const visible=state?.id===id?state:null;
  return <div className="fv-profile-streak" aria-label="App streak">
    <div><strong>{visible?.current??'—'}</strong><small>Streak</small></div>
    <div><strong>{visible?.best??'—'}</strong><small>Best</small></div>
  </div>;
}
