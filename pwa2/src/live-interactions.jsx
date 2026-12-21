import React,{useEffect,useMemo,useRef,useState} from 'react';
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
      const q=createTapQueue({submit:batch=>data.recordLiveTaps(room.id,batch,new AbortController().signal),onTotal:update});
      queue.current=q;flush=setInterval(()=>void q.flush(),1200);
    }
    return ()=>{active=false;controller.abort();clearInterval(poll);clearInterval(flush);const q=queue.current;queue.current=null;if(q)void q.close();};
  },[data,room.id,viewer]);
  return {total,tap:()=>queue.current?.tap()??false};
}

export function useLiveFollow(data,room,user){
  const [following,setFollowing]=useState(null),[busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const operation=useRef(null);
  useEffect(()=>{
    const controller=new AbortController();
    setFollowing(null);setBusy(false);setError('');
    Promise.all([data.relationship(room.host.id,controller.signal),data.policy(controller.signal)]).then(([value,policy])=>{
      if(!controller.signal.aborted&&policy==='accepted'&&user.id!==room.host.id)setFollowing(value);
    },()=>{});
    return ()=>{controller.abort();operation.current?.abort();operation.current=null;};
  },[data,room.host.id,user.id]);
  async function toggle(){
    if(following===null||operation.current)return;
    const controller=new AbortController();operation.current=controller;setBusy(true);setError('');
    try{await data.toggleFollow(room.host.id,!following,controller.signal);if(!controller.signal.aborted)setFollowing(!following);}
    catch{if(!controller.signal.aborted)setError('Follow could not be updated.');}
    finally{if(operation.current===controller){operation.current=null;if(!controller.signal.aborted)setBusy(false);}}
  }
  return {following,busy,toggle,error};
}
