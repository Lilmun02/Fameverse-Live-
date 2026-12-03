import React,{useEffect,useRef,useState} from 'react';
import {StreamVideoClient,StreamVideo,StreamCall,ParticipantView,useCallStateHooks} from '@stream-io/video-react-sdk';
import '@stream-io/video-react-sdk/dist/css/styles.css';
import {createHostTransport} from './host-transport.mjs';
import {createHostRoomData} from './host-room-data.mjs';
import {issueStreamCredentials} from './stream-credentials.mjs';
import './viewer-live.css';
import './host-live.css';
import {useLiveTaps} from './live-interactions.jsx';
import {LiveComments} from './live-comments.jsx';
import {useCohost} from './use-cohost.jsx';
import {CohostStage} from './cohost-stage.jsx';
import {HostCohostMenu} from './cohost-menu.jsx';
import {assertLiveCapture,hasLiveTrack,startupLabels,startupFailure} from './host-capture.mjs';

function SoloCamera({stream,profile,show}){
  const video=useRef(null),[playing,setPlaying]=useState(false),[error,setError]=useState(false);
  useEffect(()=>{
    const element=video.current;
    setPlaying(false);setError(false);
    if(!show||!stream||!element)return;
    let active=true;
    element.srcObject=stream;
    element.play().catch(()=>{if(active)setError(true);});
    return ()=>{active=false;element.srcObject=null;};
  },[show,stream]);
  const fallback=!show||!playing;
  return <><video ref={video} muted autoPlay playsInline onPlaying={()=>{setPlaying(true);setError(false);}} onWaiting={()=>setPlaying(false)} onError={()=>setError(true)} style={{visibility:show&&playing?'visible':'hidden'}}/>{fallback&&<div className="fv-live-wait">{profile.avatar&&<img className="fv-host-fallback" src={profile.avatar} alt=""/>}{show&&<p role="status">{error?'Camera playback blocked.':'Connecting camera…'}</p>}</div>}</>;
}

function HostStage({room,call,data,client,user,onEnd,ending,error}){
  const {useCallSession,useCameraState,useMicrophoneState,useParticipants}=useCallStateHooks();
  const participants=useParticipants();
  const cohost=useCohost({call,client,room,user,data,participants});
  const {total}=useLiveTaps(data,room,false);
  const session=useCallSession();
  const camera=useCameraState(),mic=useMicrophoneState();
  const cameraOn=!camera.isMute&&hasLiveTrack(camera.mediaStream,'video');
  const [menu,setMenu]=useState(false),[confirm,setConfirm]=useState(false),[controlError,setControlError]=useState('');
  const lock=useRef(false);
  const [flipping,setFlipping]=useState(false);
  async function change(action,isFlip=false){
    if(lock.current||ending)return;
    lock.current=true;setControlError('');if(isFlip)setFlipping(true);
    try{await action();}catch{setControlError('Could not change device setting.');}
    finally{if(isFlip)setFlipping(false);lock.current=false;}
  }
  const count=session?.participants_count_by_role?.user;
  return <div className="fv-live-canvas">
    <CohostStage activeId={cohost.activeId} hostId={user.id} participants={participants} hostProfile={room.host} hostTransitioning={flipping||!cameraOn} guestCoins={cohost.coins}><SoloCamera stream={camera.mediaStream} profile={room.host} show={cameraOn&&!flipping}/></CohostStage>
    <header className="fv-live-header"><div className="fv-live-identity">{room.host.avatar&&<img src={room.host.avatar} alt=""/>}<strong>{room.host.name}</strong></div>
      <span className="fv-live-count" aria-label="Viewers">{Number.isSafeInteger(count)?count:'—'}</span>
      <button type="button" className="fv-live-exit" aria-label="End live" disabled={ending} onClick={()=>setConfirm(true)}>×</button>
    </header>
    <div className="fv-live-hearts" aria-label="Hearts">♥ {total??'—'}</div>
    <LiveComments client={client} data={data} room={room} user={user}/>
    <div className="fv-host-toolbar"><button type="button" aria-label="Live controls" className="fv-host-menu" onClick={()=>setMenu(v=>!v)}>F</button></div>
    {menu&&<div className="fv-host-options">
      <button onClick={()=>change(()=>call.camera.toggle())}>{!camera.isMute?'Turn camera off':'Turn camera on'}</button>
      <button onClick={()=>change(()=>call.microphone.toggle())}>{!mic.isMute?'Mute microphone':'Unmute microphone'}</button>
      <button disabled={flipping||ending} onClick={()=>change(()=>call.camera.flip(),true)}>{flipping?'Switching camera…':'Flip camera'}</button>
      <HostCohostMenu cohost={cohost} participants={participants}/>
    </div>}
    {(error||controlError||cohost.error)&&<p className="fv-host-error" role="alert">{error||controlError||cohost.error}</p>}
    {confirm&&<div className="fv-host-confirm" role="alertdialog" aria-modal="true" aria-label="End live"><p>End this live?</p><button disabled={ending||cohost.busy} onClick={async()=>{await cohost.dispose();await onEnd();}}>{ending?'Ending…':'End Live'}</button><button disabled={ending} onClick={()=>setConfirm(false)}>Cancel</button></div>}
  </div>;
}

export function HostLive({data,client,user,draft,profile,onExit}){
  const [state,setState]=useState({loading:true}),[ending,setEnding]=useState(false),[error,setError]=useState('');
  const [phase,setPhase]=useState('permission');
  const transport=useRef(null);
  const active=useRef(false);
  useEffect(()=>{
    active.current=true;
    const t=createHostTransport({
      user,draft,profile,roomData:createHostRoomData({client,userId:user.id,policy:data.policy}),
      probeMedia:async()=>{
        const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'user'}},audio:true});
        stream.getTracks().forEach(track=>track.stop());
      },
      verifyCapture:assertLiveCapture,
      onPhase:value=>{if(active.current)setPhase(value);},
      getCredentials:(roomId,signal)=>issueStreamCredentials({client,userId:user.id,roomId,role:'host',signal}),
      makeClient:credentials=>new StreamVideoClient({apiKey:credentials.apiKey,user:{id:credentials.userId,name:profile.name,image:profile.avatar||undefined},token:credentials.token}),
      onJoined:value=>{if(active.current)setState(value);},
      onError:(_error,failedPhase)=>{if(active.current){setError(failedPhase?startupFailure(failedPhase):'Live connection or cleanup failed. Retry ending the live.');setState(s=>({...s,loading:false}));}},
      onEnded:()=>{if(active.current)onExit();}
    });
    transport.current=t;t.start();
    return ()=>{active.current=false;void t.stop().catch(()=>{});};
  },[client,user.id,data,draft,profile,onExit]);
  async function end(){if(ending)return;setEnding(true);try{await transport.current.stop();}catch{setEnding(false);}}
  if(!state.call)return <div className="fv-live-canvas"><div className="fv-live-wait">{state.loading?<p role="status">{startupLabels[phase]||'Starting live…'}</p>:<p role="alert">{error}</p>}<button onClick={end} disabled={ending}>{ending?'Ending…':'Back'}</button></div></div>;
  return <StreamVideo client={state.client}><StreamCall call={state.call}><HostStage room={state.room} data={data} client={client} user={user} call={state.call} ending={ending} error={error} onEnd={end}/></StreamCall></StreamVideo>;
}
