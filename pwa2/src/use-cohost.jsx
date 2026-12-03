import {useEffect,useRef,useState} from 'react';
import {createCohostController} from './cohost-controller.mjs';
import {createCohostData} from './cohost-data.mjs';
const initial={requests:[],eligible:[],invite:null,activeId:null,busy:false,exchange:null,ownActive:false};
export function useCohost({call,client,room,user,data,participants}){
  const current=useRef(participants);current.current=participants;
  const instance=useRef(null),[state,setState]=useState(initial),[error,setError]=useState(''),[allowed,setAllowed]=useState(false),[coins,setCoins]=useState(null);
  useEffect(()=>{
    const abort=new AbortController();
    let controller;
    try{
      controller=createCohostController({call,room,userId:user.id,data:createCohostData({client,userId:user.id,room,policy:data.policy}),policy:data.policy,participants:()=>current.current,onChange:value=>{if(!abort.signal.aborted)setState(value);},onError:()=>{if(!abort.signal.aborted)setError('Co-host operation could not be completed.');}});
      instance.current=controller;controller.start();
      data.policy(abort.signal).then(value=>{if(!abort.signal.aborted)setAllowed(value==='accepted');},()=>{});
    }catch{setError('Co-hosting unavailable.');}
    return ()=>{abort.abort();instance.current=null;void controller?.dispose().catch(()=>{});};
  },[call,client,room.id,user.id,data]);
  useEffect(()=>{
    setCoins(null);
    if(!state.activeId)return;
    const abort=new AbortController();
    const repository=createCohostData({client,userId:user.id,room,policy:data.policy});
    let busy=false;
    const read=async()=>{
      if(busy||abort.signal.aborted)return;busy=true;
      try{const value=await repository.coins(state.activeId,abort.signal);if(!abort.signal.aborted)setCoins(value);}
      catch{if(!abort.signal.aborted)setCoins(null);}
      finally{busy=false;}
    };
    void read();const timer=setInterval(read,5000);
    return ()=>{abort.abort();clearInterval(timer);};
  },[state.activeId,client,user.id,room.id,data]);
  const invoke=(action,...args)=>{setError('');return instance.current?.[action](...args);};
  return {...state,error,allowed,coins,invoke,dispose:()=>instance.current?.dispose()};
}
