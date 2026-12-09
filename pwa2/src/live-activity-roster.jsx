import React,{useEffect,useState} from 'react';

export function LiveActivityRoster({data,roomId,ids,page}){
  const key=JSON.stringify(ids);
  const [state,setState]=useState({key:'',rows:[],status:'loading'});
  useEffect(()=>{
    const controller=new AbortController();
    const roster=JSON.parse(key);
    if(!roster.length){setState({key,rows:[],status:'ready'});return ()=>controller.abort();}
    let busy=false;
    async function refresh(){
      if(busy||controller.signal.aborted)return;
      busy=true;
      try{
        const rows=await data.liveViewerActivity(roomId,roster,controller.signal);
        if(!controller.signal.aborted)setState({key,rows,status:'ready'});
      }catch{
        if(!controller.signal.aborted)setState({key,rows:[],status:'error'});
      }finally{busy=false;}
    }
    setState({key,rows:[],status:'loading'});
    void refresh();
    const timer=setInterval(refresh,10000);
    return ()=>{controller.abort();clearInterval(timer);};
  },[data,roomId,key]);
  const visible=state.key===key?state:{rows:[],status:'loading'};
  const rows=page==='taps'?visible.rows.filter(r=>r.taps>0).sort((a,b)=>b.taps-a.taps):visible.rows;
  return <div className="fv-activity-roster" aria-label={page==='taps'?'Connected supporters':'Connected viewers'}>
    <h3>{page==='taps'?'Connected supporters':'Connected viewers'}</h3>
    {visible.status==='loading'&&<p role="status">Loading activity…</p>}
    {visible.status==='error'&&<p role="status">Viewer activity unavailable.</p>}
    {visible.status==='ready'&&!rows.length&&<p>No verified {page==='taps'?'supporters':'viewers'} to show.</p>}
    {rows.map(row=><div className="fv-activity-person" key={row.id}><span>{row.name}</span>{page==='taps'&&<strong>{row.taps}</strong>}</div>)}
    {visible.status==='ready'&&visible.rows.length<ids.length&&<small>Some viewer identities are unavailable.</small>}
  </div>;
}
