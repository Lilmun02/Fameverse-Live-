import React,{useEffect,useRef,useState} from 'react';
import {StreamVideoClient,StreamVideo,StreamCall,useCallStateHooks} from '@stream-io/video-react-sdk';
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
import {assertLiveCapture,checkCapturePermission,hasLiveTrack,startupFailure,toggleCaptureDevice,flipCaptureCamera,waitForCameraFrame} from './host-capture.mjs';
import {LiveHeader} from './live-header.jsx';
import {LiveGifts} from './live-gifts.jsx';
import {LiveActionButtons} from './live-action-buttons.jsx';
import {useLiveKeyboard} from './use-live-keyboard.jsx';
import EndLiveSummaryPanel from './end-live-summary.jsx';
import {loadEndLiveSummary} from './end-live-summary-data.mjs';
import {createLiveTransitionGate} from './live-transition-gate.mjs';
import {createHostEndAction} from './host-end-action.mjs';

function SoloCamera({stream,profile,show,onFrame}){
  const video=useRef(null),[playing,setPlaying]=useState(false),[error,setError]=useState(false);
  useEffect(()=>{
    const element=video.current;
    setPlaying(false);setError(false);
    if(!show||!stream||!element)return;
    let active=true;
    element.muted=true;
    element.playsInline=true;
    element.srcObject=stream;
    const ready=()=>{if(active&&element.srcObject===stream&&element.readyState>=2&&element.videoWidth>0){setPlaying(true);setError(false);onFrame?.();}};
    element.addEventListener('loadeddata',ready);element.addEventListener('canplay',ready);
    let playingRequest=null;
    function resume(){
      if(!active||element.srcObject!==stream||document.hidden||!element.paused||playingRequest)return;
      // A browser can pause inline playback during backgrounding even while
      // SDK capture is still active. Resume this element, not the device.
      playingRequest=element.play().then(ready).catch(()=>{if(active){setPlaying(false);setError(true);}}).finally(()=>{playingRequest=null;});
    }
    document.addEventListener('visibilitychange',resume);window.addEventListener('pageshow',resume);
    resume();
    const watchdog=setTimeout(()=>{if(active&&!(element.readyState>=2&&element.videoWidth>0))setError(true);else ready();},5000);
    return ()=>{active=false;clearTimeout(watchdog);element.removeEventListener('loadeddata',ready);element.removeEventListener('canplay',ready);document.removeEventListener('visibilitychange',resume);window.removeEventListener('pageshow',resume);element.srcObject=null;};
  },[show,stream,onFrame]);
  const fallback=!show||!playing;
  return <><video ref={video} muted autoPlay playsInline onPlaying={event=>{if(show&&event.currentTarget.srcObject===stream&&event.currentTarget.readyState>=2&&event.currentTarget.videoWidth>0){setPlaying(true);setError(false);onFrame?.();}}} onError={()=>{setPlaying(false);setError(true);}} style={{visibility:show?'visible':'hidden'}}/>{fallback&&<div className="fv-live-wait">{profile.avatar&&<img className="fv-host-fallback" src={profile.avatar} alt=""/>}{show&&<p role="status">{error?'Camera playback unavailable. Try turning the camera off and on from Live controls.':'Connecting camera…'}</p>}</div>}</>;
}

export function HostStage({room,call,data,client,user,onEnd,ending,error}){
  const {useCallSession,useCameraState,useMicrophoneState,useParticipants}=useCallStateHooks();
  const stage=useLiveKeyboard();
  const [giftOpen,setGiftOpen]=useState(null),[profileRequest,setProfileRequest]=useState(null);const activity=useRef(null),receive=useRef(null);
  const participants=useParticipants();
  const [supporters,setSupporters]=useState([]);
  const cohost=useCohost({call,client,room,user,data,participants});
  const {total}=useLiveTaps(data,room,false);
  const session=useCallSession();
  const camera=useCameraState(),mic=useMicrophoneState();
  const cameraOn=!camera.isMute&&hasLiveTrack(camera.mediaStream,'video');
  const [menu,setMenu]=useState(false),[confirm,setConfirm]=useState(false),[controlError,setControlError]=useState('');
  const lock=useRef(false),endAction=useRef(null);
  if(!endAction.current)endAction.current=createHostEndAction();
  const [endPreparing,setEndPreparing]=useState(false);
  const [flipping,setFlipping]=useState(false);
  async function change(action,isFlip=false){
    if(lock.current||ending||endAction.current.busy())return;
    lock.current=true;setControlError('');if(isFlip)setFlipping(true);
    try{await action();}catch{setControlError('Could not change device setting.');}
    finally{if(isFlip)setFlipping(false);lock.current=false;}
  }
  async function confirmEnd(){
    if(lock.current||ending||endAction.current.busy()||cohost.busy||flipping)return;
    setEndPreparing(true);setControlError('');
    try{await endAction.current.run(async()=>{await cohost.dispose();await onEnd(count);});}
    catch{setControlError('Could not finish live. Retry ending the live.');}
    finally{setEndPreparing(false);}
  }
  const count=session?.participants_count_by_role?.user??Math.max(0,new Set(participants.filter(p=>p.userId&&p.userId!==room.host.id).map(p=>p.userId)).size);
  return <div className="fv-live-canvas" ref={stage}>
    <CohostStage activeId={cohost.activeId} hostId={user.id} participants={participants} hostProfile={room.host} hostTransitioning={flipping||!cameraOn} guestCoins={cohost.coins}><SoloCamera stream={camera.mediaStream} profile={room.host} show={cameraOn&&!flipping}/></CohostStage>
    <LiveHeader supporters={supporters} data={data} participants={participants} onProfile={()=>setProfileRequest({id:room.host.id})} host={room.host} count={count} taps={total} onExit={()=>setConfirm(true)} exitLabel="End live" exitDisabled={ending||endPreparing}/>
    <LiveComments profileBlocked={Boolean(giftOpen||menu||confirm)} profileRequest={profileRequest} client={client} data={data} room={room} user={user} activity={activity} receive={receive}/>
    <LiveGifts onSupporters={setSupporters} key={room.id} client={client} data={data} room={room} user={user} participants={participants} activeId={cohost.activeId} activity={activity} receive={receive} open={giftOpen} setOpen={setGiftOpen}/>
    <LiveActionButtons setOpen={value=>{setMenu(false);setGiftOpen(value);}} onMenu={()=>setMenu(v=>!v)}/>
    {menu&&<div className="fv-host-options">
      <button onClick={()=>change(()=>toggleCaptureDevice(call.camera,'camera',!camera.isMute,navigator,()=>call.camera.toggle()))}>{!camera.isMute?'Turn camera off':'Turn camera on'}</button>
      <button onClick={()=>change(()=>toggleCaptureDevice(call.microphone,'microphone',!mic.isMute,navigator,()=>call.microphone.toggle()))}>{!mic.isMute?'Mute microphone':'Unmute microphone'}</button>
      <button disabled={flipping||ending||endPreparing} onClick={()=>change(()=>flipCaptureCamera(call.camera,!camera.isMute,navigator,()=>call.camera.flip()),true)}>{flipping?'Switching camera…':'Flip camera'}</button>
      <HostCohostMenu cohost={cohost} participants={participants}/>
    </div>}
    {!confirm&&(error||controlError||cohost.error)&&<p className="fv-host-error" role="alert">{error||controlError||cohost.error}</p>}
    {confirm&&<div className="fv-host-confirm" role="alertdialog" aria-modal="true" aria-label="End live"><p>End this live?</p>
      {(error||controlError||cohost.error)&&<p role="alert">{error||controlError||cohost.error}</p>}<button disabled={ending||endPreparing||cohost.busy||flipping} onClick={confirmEnd}>{ending||endPreparing?'Ending…':'End Live'}</button><button disabled={ending||endPreparing} onClick={()=>setConfirm(false)}>Cancel</button></div>}
  </div>;
}

export function HostLive({data,client,user,draft,profile,onExit}){
  const [state,setState]=useState({loading:true}),[ending,setEnding]=useState(false),[error,setError]=useState('');
  const transport=useRef(null),viewerCount=useRef(null);
  const [summary,setSummary]=useState(null),[summarizing,setSummarizing]=useState(false);
  const gate=useRef(null);if(!gate.current)gate.current=createLiveTransitionGate();
  useEffect(()=>{
    let active=true,session=null;
    const summaryController=new AbortController();
    setState({loading:true});setError('');
    const t=createHostTransport({
      user,draft,profile,roomData:createHostRoomData({client,userId:user.id,policy:data.policy}),
      probeMedia:async()=>{
        // SDK owns capture; do not open and then reopen a second stream.
        if(!navigator.mediaDevices?.getUserMedia)throw Error('Media access unavailable');
        await checkCapturePermission();
      },
      verifyCapture:assertLiveCapture,
      previewCapture:(call,signal)=>waitForCameraFrame(signal,onFrame=>{
        if(active)setState({loading:true,preview:{stream:call.camera.state.mediaStream,onFrame}});
      }),
      getCredentials:(roomId,signal)=>issueStreamCredentials({client,userId:user.id,roomId,role:'host',signal}),
      makeClient:credentials=>new StreamVideoClient({apiKey:credentials.apiKey,user:{id:credentials.userId,name:profile.name,image:profile.avatar||undefined},token:credentials.token}),
      onJoined:value=>{if(active){session={room:value.room};setState(value);}},
      onError:(_error,failedPhase)=>{if(active){setError(failedPhase?startupFailure(failedPhase):'Live connection or cleanup failed. Retry ending the live.');setState(s=>({...s,preview:null,loading:false}));}},
      onEnded:({startedAt,endedAt})=>{
        if(!active)return;
        if(!session){onExit();return;}
        setState({loading:false});setSummarizing(true);
        void loadEndLiveSummary({client,data,userId:user.id,room:session.room,startedAt,endedAt,viewerCount:viewerCount.current,signal:summaryController.signal}).then(value=>{if(active){setSummary(value);setSummarizing(false);}});
      }
    });
    transport.current=t;
    const release=gate.current.enter({start:()=>t.start(),stop:()=>t.stop(),onBlocked:()=>{if(active){setError('Previous live cleanup was not confirmed. Return to setup before trying again.');setState({loading:false});}}});
    return ()=>{active=false;summaryController.abort();if(transport.current===t)transport.current=null;void release().catch(()=>{});};
  },[client,user.id,data,draft,profile,onExit]);
  async function end(count){if(ending)return;viewerCount.current=Number.isSafeInteger(count)&&count>=0?count:null;const current=transport.current;if(!current){onExit();return;}setEnding(true);try{await current.stop();}catch{setEnding(false);}}
  if(summary)return <EndLiveSummaryPanel summary={summary} onDone={onExit}/>;
  if(summarizing)return <p role="status">Preparing session summary…</p>;
  if(!state.call)return <div className="fv-live-canvas">{state.preview&&<SoloCamera stream={state.preview.stream} profile={profile} show={true} onFrame={state.preview.onFrame}/>}<div className={state.preview?"fv-live-preview-status":"fv-live-wait"}>{state.loading?<p role="status">Starting live…</p>:<p role="alert">{error}</p>}<button onClick={end} disabled={ending}>{ending?'Ending…':'Back'}</button></div></div>;
  return <StreamVideo client={state.client}><StreamCall call={state.call}><HostStage room={state.room} data={data} client={client} user={user} call={state.call} ending={ending} error={error} onEnd={end}/></StreamCall></StreamVideo>;
}
