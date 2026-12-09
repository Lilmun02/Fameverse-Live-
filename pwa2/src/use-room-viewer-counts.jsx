import {useEffect,useState} from 'react';
export function useRoomViewerCounts(data,rooms){
  const key=JSON.stringify(rooms.map(r=>r.id).sort());
  const [state,setState]=useState({key:'',counts:{}});
  useEffect(()=>{
    const controller=new AbortController();
    const ids=JSON.parse(key);
    if(!ids.length)return ()=>controller.abort();
    let busy=false;
    async function refresh(){
      if(busy||controller.signal.aborted||document.visibilityState!=='visible')return;
      busy=true;
      try{
        const counts=await data.roomViewerCounts(ids.map(id=>({id})),controller.signal);
        if(!controller.signal.aborted)setState({key,counts});
      }catch{
        if(!controller.signal.aborted)setState({key,counts:{}});
      }finally{busy=false;}
    }
    void refresh();
    const timer=setInterval(refresh,30000);
    document.addEventListener('visibilitychange',refresh);
    return ()=>{controller.abort();clearInterval(timer);document.removeEventListener('visibilitychange',refresh);};
  },[data,key]);
  const counts=state.key===key?state.counts:{};
  return rooms.map(room=>({...room,viewerCount:counts[room.id]}));
}
