import React,{useEffect,useRef,useState} from 'react';
import {StreamVideoClient,StreamVideo,StreamCall,ParticipantView,useCallStateHooks} from '@stream-io/video-react-sdk';
import '@stream-io/video-react-sdk/dist/css/styles.css';
import {issueStreamCredentials} from './stream-credentials.mjs';
import {createViewerTransport} from './viewer-transport.mjs';
import './viewer-live.css';
import {useLiveTaps,useLiveFollow} from './live-interactions.jsx';
import {LiveComments} from './live-comments.jsx';
import {useCohost} from './use-cohost.jsx';
import {CohostStage} from './cohost-stage.jsx';
import {ViewerCohostMenu} from './cohost-menu.jsx';
import './host-live.css';
import {swipeDirection} from './live-feed.mjs';

function LiveVideo({room,data,client,user,call,onExit,onSwipe}){
  const {useParticipants,useCallSession,useCameraState,useMicrophoneState}=useCallStateHooks();
  const participants=useParticipants();
  const cohost=useCohost({call,client,room,user,data,participants});
  const camera=useCameraState(),mic=useMicrophoneState();
  const [menu,setMenu]=useState(false),[flipping,setFlipping]=useState(false),[deviceError,setDeviceError]=useState('');
  const lock=useRef(false),gesture=useRef(null),suppressTap=useRef(false),switchLock=useRef(false);
  const [switchError,setSwitchError]=useState('');
  const switchBlocked=useRef(false);switchBlocked.current=Boolean(cohost.ownActive||cohost.exchange||cohost.invite||cohost.busy||menu);
  async function device(action,flip=false){if(lock.current||!cohost.ownActive)return;lock.current=true;setDeviceError('');if(flip)setFlipping(true);try{await action();}catch{setDeviceError('Could not change device setting.');}finally{lock.current=false;if(flip)setFlipping(false);}}
  const leave=async()=>{await cohost.dispose();onExit();};
  const {total,tap}=useLiveTaps(data,room,true);
  function startGesture(event){suppressTap.current=false;const p=event.touches[0];gesture.current=event.touches.length===1&&p?{x:p.clientX,y:p.clientY}:null;}
  async function endGesture(event){
    const p=event.changedTouches[0],direction=swipeDirection(gesture.current,p&&{x:p.clientX,y:p.clientY});gesture.current=null;
    if(!direction)return;
    suppressTap.current=true;
    if(!onSwipe||switchLock.current||cohost.ownActive||cohost.exchange||cohost.invite||cohost.busy||menu)return;
    switchLock.current=true;setSwitchError('');
    try{await onSwipe(direction,async()=>{if(switchBlocked.current)return false;await cohost.dispose();return true;});}catch{setSwitchError('Could not switch live.');}finally{switchLock.current=false;}
  }
  function tapStage(event){if(suppressTap.current&&event.detail!==0){suppressTap.current=false;return;}tap();}

  const follow=useLiveFollow(data,room,user);
  const session=useCallSession();
  const host=participants.find(p=>p.userId===room.host.id);
  const count=session?.participants_count_by_role?.user;
  const ended=Boolean(session?.live_ended_at||session?.ended_at);
  useEffect(()=>{if(ended)onExit();},[ended,onExit]);
  return <div className="fv-live-canvas">
    <CohostStage activeId={cohost.activeId} hostId={room.host.id} participants={participants} hostProfile={room.host} guestTransitioning={cohost.ownActive&&(flipping||camera.status!=='enabled')} guestCoins={cohost.coins}>{host?<ParticipantView participant={host} trackType="videoTrack" ParticipantViewUI={null}/>:<div className="fv-live-wait" role="status">Connecting to creator…</div>}</CohostStage>
    <button type="button" className="fv-live-tap-stage" aria-label="Send a heart" onTouchStart={startGesture} onTouchEnd={endGesture} onTouchCancel={()=>{gesture.current=null;suppressTap.current=true;}} onClick={tapStage}/>
    <header className="fv-live-header">
      <div className="fv-live-identity">{room.host.avatar&&<img src={room.host.avatar} alt=""/>}<strong>{room.host.name}</strong>{follow.following!==null&&<button type="button" className="fv-live-follow" disabled={follow.busy} onClick={follow.toggle}>{follow.following?'Following':'Follow'}</button>}</div>
      <span className="fv-live-count" aria-label="Viewers">{Number.isSafeInteger(count)?count:'—'}</span>
      <button className="fv-live-exit" type="button" aria-label="Leave live" onClick={leave}>×</button>
    </header>
    <div className="fv-live-hearts" aria-label="Hearts">♥ {total??'—'}</div>
    <LiveComments client={client} data={data} room={room} user={user}/>
    {(menu||cohost.invite)&&<div className="fv-host-options">{cohost.ownActive&&<><button onClick={()=>device(()=>call.camera.toggle())}>{camera.status==='enabled'?'Turn camera off':'Turn camera on'}</button><button onClick={()=>device(()=>call.microphone.toggle())}>{mic.status==='enabled'?'Mute microphone':'Unmute microphone'}</button><button disabled={flipping} onClick={()=>device(()=>call.camera.flip(),true)}>Flip camera</button></>}<ViewerCohostMenu cohost={cohost} call={call}/></div>}
    {(cohost.allowed||cohost.ownActive||cohost.invite)&&<div className="fv-host-toolbar"><button type="button" aria-label="Live controls" className="fv-host-menu" onClick={()=>setMenu(v=>!v)}>F</button></div>}
    {(follow.error||cohost.error||deviceError||switchError)&&<p className="fv-live-feedback" role="alert">{follow.error||cohost.error||deviceError||switchError}</p>}
  </div>;
}
export function ViewerLive({room,client,user,data,onExit,resolveNext,onSwitch}){
  const [state,setState]=useState({loading:true});
  const [attempt,setAttempt]=useState(0);
  const transportRef=useRef(null),lifetime=useRef(null);
  async function switchRoom(direction,beforeSwitch){
    const signal=lifetime.current?.signal,transport=transportRef.current;
    if(!signal||signal.aborted||!transport||!resolveNext)return;
    const next=await resolveNext(direction,signal);
    if(!next||next.id===room.id||signal.aborted)return;
    const safe=await beforeSwitch();
    if(!safe||signal.aborted)return;
    try{await transport.dispose();}catch(error){if(!signal.aborted)onExit();throw error;}
    if(!signal.aborted)onSwitch(next);
  }
  useEffect(()=>{
    setState({loading:true});
    const transport=createViewerTransport({
      room,user,getCredentials:signal=>issueStreamCredentials({client,userId:user.id,roomId:room.id,role:'viewer',signal}),
      makeClient:credentials=>new StreamVideoClient({apiKey:credentials.apiKey,user:{id:credentials.userId},token:credentials.token}),
      onJoined:value=>setState(value),onError:()=>setState({error:true})
    });
    const abort=new AbortController();lifetime.current=abort;transportRef.current=transport;
    transport.start();
    return ()=>{abort.abort();if(transportRef.current===transport)transportRef.current=null;void transport.dispose().catch(()=>{});};
  },[room.id,user.id,client,attempt]);
  if(!state.call)return <div className="fv-live-canvas"><div className="fv-live-wait">{state.error?<><p role="alert">Could not join this live.</p><button onClick={()=>setAttempt(n=>n+1)}>Retry</button></>:<p role="status">Connecting…</p>}<button onClick={onExit}>Back</button></div></div>;
  return <StreamVideo client={state.client}><StreamCall call={state.call}><LiveVideo room={room} data={data} client={client} user={user} call={state.call} onExit={onExit} onSwipe={resolveNext?switchRoom:undefined}/></StreamCall></StreamVideo>;
}
