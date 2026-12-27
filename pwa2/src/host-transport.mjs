// Native broadcaster lifecycle, dependency-injected for isolated regression tests.
export function createHostTransport({roomData,getCredentials,makeClient,user,draft,profile,probeMedia,verifyCapture=()=>{},previewCapture=()=>{},onPhase=()=>{},onJoined,onError,onEnded,scheduler=globalThis}){
  let room=null,client=null,call=null,live=false,attemptedLive=false,timer=null,started=null,stopping=null,cancelled=false,heartbeat=null,ended=false;
  const controller=new AbortController();
  let phase='permission',heartbeatFailures=0,cameraReleased=false,micReleased=false;
  let liveSession=null,timing={startedAt:null,endedAt:null};
  const progress=value=>{phase=value;onPhase(value);};
  const assertActive=()=>{if(cancelled)throw Error('Broadcast cancelled');};
  async function release(){
    if(timer!==null){scheduler.clearInterval(timer);timer=null;}
    if(heartbeat)await heartbeat.catch(()=>{});
    let failure=null;
    if(call){
      if(attemptedLive)try{
        const result=await call.stopLive();attemptedLive=false;
        const session=result?.call?.session,start=typeof session?.live_started_at==='string'?Date.parse(session.live_started_at):NaN,end=typeof session?.live_ended_at==='string'?Date.parse(session.live_ended_at):NaN;
        // The matching provider session, not teardown latency or local wall time, defines the broadcast.
        if(liveSession?.id&&session?.id===liveSession.id&&start===Date.parse(liveSession.live_started_at)&&Number.isFinite(start)&&Number.isFinite(end)&&end>=start)timing={startedAt:start,endedAt:end};
      }catch(error){failure=error;}
      if(!cameraReleased)try{await call.camera.disable?.();cameraReleased=true;}catch(error){failure??=error;}
      if(!micReleased)try{await call.microphone.disable?.();micReleased=true;}catch(error){failure??=error;}
      // Retain handles until each release step is confirmed so a retry never
      // reports completion from discarded state or repeats successful shutdown.
      if(!attemptedLive&&cameraReleased&&micReleased)try{await call.leave();call=null;}catch(error){failure??=error;}
    }
    if(client&&!call){try{await client.disconnectUser();client=null;}catch(error){failure??=error;}}
    if(room){
      try{await roomData.end(room,new AbortController().signal);room=null;}catch(error){failure??=error;}
    }
    live=false;
    if(failure)throw failure;
  }
  return {
    start(){
      if(started)return started;
      started=(async()=>{
        try{
          assertActive();
          progress('permission');await probeMedia();assertActive();
          progress('room');room=await roomData.open({...draft,profile},controller.signal);assertActive();
          progress('credentials');const credentials=await getCredentials(room.id,controller.signal);assertActive();
          if(credentials.userId!==user.id||credentials.callId!=='fv_'+room.id)throw Error('Wrong host credentials');
          client=makeClient(credentials,user);
          call=client.call('livestream',credentials.callId);
          // SDK getOrCreate applies server default-on settings to pristine devices.
          // Explicitly initialize them off, then make exactly one capture attempt below.
          await call.camera.disable();assertActive();
          await call.microphone.disable();assertActive();
          progress('create');await call.getOrCreate({data:{members:[{user_id:user.id,role:'host'}]}});assertActive();
          progress('media');await call.camera.enable();assertActive();await call.microphone.enable();assertActive();
          progress('join');await call.join({create:false});assertActive();
          progress('capture');await verifyCapture(call);assertActive();
          await previewCapture(call,controller.signal);assertActive();
          progress('publish');attemptedLive=true;const published=await call.goLive();liveSession=published?.call?.session??null;live=true;assertActive();
          timer=scheduler.setInterval(()=>{
            if(cancelled||!live||heartbeat)return;
            heartbeat=roomData.heartbeat(room,controller.signal).then(()=>{heartbeatFailures=0;}).catch(error=>{
              if(cancelled)return;
              heartbeatFailures++;
              // A single transient network failure must not terminate a live room.
              // Stop immediately if authority says the room is ended; otherwise
              // stop after two failed 15-second ticks, before the 45-second listing cutoff.
              if(error?.code==='LIVE_ROOM_INACTIVE'||error?.code==='LIVE_ACCOUNT_CHANGED'||heartbeatFailures>=2){
                onError(error);void this.stop().catch(()=>{});
              }
            }).finally(()=>{heartbeat=null;});
          },15000);
          onJoined({room,client,call});
        }catch(error){
          try{await release();}catch(cleanupError){if(!cancelled)onError(cleanupError);}
          if(!cancelled)onError(error,phase);
        }
      })();
      return started;
    },
    stop(){
      if(stopping)return stopping;
      if(ended)return Promise.resolve();
      cancelled=true;controller.abort();
      stopping=(async()=>{
        await started;
        await release();
        ended=true;onEnded(timing);
      })().catch(error=>{onError(error);throw error;}).finally(()=>{stopping=null;});
      return stopping;
    }
  };
}
