import React,{useEffect,useRef,useState} from 'react';
import {createTapQueue} from './live-taps.mjs';

export function useLiveTaps(data,room,viewer){
  const [total,setTotal]=useState(null);
  const queue=useRef(null);
  useEffect(()=>{
    const controller=new AbortController();
    let busy=false,active=true;
    const update=n=>{if(active)setTotal(previous=>previous===null?n:Math.max(previous,n));};
    const load=async()=>{
      if(busy)return;
      busy=true;
      try{update(await data.liveTapTotal(room.id,controller.signal));}catch{}finally{busy=false;}
    };
    setTotal(null);void load();
    const poll=setInterval(load,2000);
    let flush;
    if(viewer){
      const q=createTapQueue({submit:batch=>data.recordLiveTaps(room.id,batch,controller.signal),onTotal:update});
      queue.current=q;flush=setInterval(()=>void q.flush(),1200);
    }
    return ()=>{active=false;controller.abort();clearInterval(poll);clearInterval(flush);const q=queue.current;queue.current=null;if(q)void q.close({discardPending:true});};
  },[data,room.id,viewer]);
  return {total,tap:()=>queue.current?.tap()??false};
}

export function useLiveFollow(data,room,user){
  const [following,setFollowing]=useState(null),[busy,setBusy]=useState(false);
  const [error,setError]=useState(''),[revision,setRevision]=useState(0);
  const operation=useRef(null),initialRead=useRef(null);
  useEffect(()=>{
    const controller=new AbortController();initialRead.current=controller;
    setFollowing(null);setBusy(false);setError('');setRevision(0);
    Promise.all([data.relationship(room.host.id,controller.signal),data.policy(controller.signal)]).then(([value,policy])=>{
      if(!controller.signal.aborted&&policy==='accepted'&&user.id!==room.host.id)setFollowing(value);
    },()=>{});
    return ()=>{controller.abort();operation.current?.abort();operation.current=null;};
  },[data,room.host.id,user.id]);
  async function change(next){
    if(user.id===room.host.id||operation.current)return false;
    const controller=new AbortController();operation.current=controller;setBusy(true);setError('');
    try{
      await data.toggleFollow(room.host.id,next,controller.signal);
      if(controller.signal.aborted)return false;
      // Only a successful verified mutation supersedes the original relationship read.
      initialRead.current?.abort();
      setFollowing(next);setRevision(n=>n+1);return true;
    }
    catch{if(!controller.signal.aborted)setError('Follow could not be updated.');return false;}
    finally{if(operation.current===controller){operation.current=null;if(!controller.signal.aborted)setBusy(false);}}
  }
  function toggle(){if(following!==null)return change(!following);}
  // The mini-profile may follow but never unfollow. Both surfaces share one write lock.
  function followOnly(){return change(true);}
  return {following,busy,toggle,error,revision,followOnly};
}
