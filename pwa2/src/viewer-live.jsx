import React,{useEffect,useState} from 'react';
import {StreamVideoClient,StreamVideo,StreamCall,ParticipantView,useCallStateHooks} from '@stream-io/video-react-sdk';
import '@stream-io/video-react-sdk/dist/css/styles.css';
import {issueStreamCredentials} from './stream-credentials.mjs';
import {createViewerTransport} from './viewer-transport.mjs';
import './viewer-live.css';
import {useLiveTaps,useLiveFollow} from './live-interactions.jsx';
import {LiveComments} from './live-comments.jsx';

function LiveVideo({room,data,client,user,onExit}){
  const {useParticipants,useCallSession}=useCallStateHooks();
  const participants=useParticipants();
  const {total,tap}=useLiveTaps(data,room,true);
  const follow=useLiveFollow(data,room,user);
  const session=useCallSession();
  const host=participants.find(p=>p.userId===room.host.id);
  const count=session?.participants_count_by_role?.user;
  const ended=Boolean(session?.live_ended_at||session?.ended_at);
  useEffect(()=>{if(ended)onExit();},[ended,onExit]);
  return <div className="fv-live-canvas">
    {host?<ParticipantView participant={host} trackType="videoTrack" ParticipantViewUI={null}/>:<div className="fv-live-wait" role="status">Connecting to creator…</div>}
    <button type="button" className="fv-live-tap-stage" aria-label="Send a heart" onClick={tap}/>
    <header className="fv-live-header">
      <div className="fv-live-identity">{room.host.avatar&&<img src={room.host.avatar} alt=""/>}<strong>{room.host.name}</strong>{follow.following!==null&&<button type="button" className="fv-live-follow" disabled={follow.busy} onClick={follow.toggle}>{follow.following?'Following':'Follow'}</button>}</div>
      <span className="fv-live-count" aria-label="Viewers">{Number.isSafeInteger(count)?count:'—'}</span>
      <button className="fv-live-exit" type="button" aria-label="Leave live" onClick={onExit}>×</button>
    </header>
    <div className="fv-live-hearts" aria-label="Hearts">♥ {total??'—'}</div>
    <LiveComments client={client} data={data} room={room} user={user}/>
    {follow.error&&<p className="fv-live-feedback" role="alert">{follow.error}</p>}
  </div>;
}
export function ViewerLive({room,client,user,data,onExit}){
  const [state,setState]=useState({loading:true});
  const [attempt,setAttempt]=useState(0);
  useEffect(()=>{
    setState({loading:true});
    const transport=createViewerTransport({
      room,user,getCredentials:signal=>issueStreamCredentials({client,userId:user.id,roomId:room.id,role:'viewer',signal}),
      makeClient:credentials=>new StreamVideoClient({apiKey:credentials.apiKey,user:{id:credentials.userId},token:credentials.token}),
      onJoined:value=>setState(value),onError:()=>setState({error:true})
    });
    transport.start();
    return ()=>{void transport.dispose();};
  },[room.id,user.id,client,attempt]);
  if(!state.call)return <div className="fv-live-canvas"><div className="fv-live-wait">{state.error?<><p role="alert">Could not join this live.</p><button onClick={()=>setAttempt(n=>n+1)}>Retry</button></>:<p role="status">Connecting…</p>}<button onClick={onExit}>Back</button></div></div>;
  return <StreamVideo client={state.client}><StreamCall call={state.call}><LiveVideo room={room} data={data} client={client} user={user} onExit={onExit}/></StreamCall></StreamVideo>;
}
