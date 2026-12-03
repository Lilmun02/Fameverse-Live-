// Native broadcaster lifecycle, dependency-injected for isolated regression tests.
export function createHostTransport({roomData,getCredentials,makeClient,user,draft,profile,probeMedia,onJoined,onError,onEnded,scheduler=globalThis}){
  let room=null,client=null,call=null,live=false,attemptedLive=false,timer=null,started=null,stopping=null,cancelled=false,heartbeat=null;
  const controller=new AbortController();
  const assertActive=()=>{if(cancelled)throw Error('Broadcast cancelled');};
  async function release(){
    if(timer!==null){scheduler.clearInterval(timer);timer=null;}
    if(heartbeat)await heartbeat.catch(()=>{});
    let failure=null;
    if(call){
      if(attemptedLive)try{await call.stopLive();}catch(error){failure=error;}
      try{await call.leave();}catch(error){failure??=error;}
      call=null;
    }
    if(client){try{await client.disconnectUser();}catch(error){failure??=error;}client=null;}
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
          await probeMedia();assertActive();
          room=await roomData.open({...draft,profile},controller.signal);assertActive();
          const credentials=await getCredentials(room.id,controller.signal);assertActive();
          if(credentials.userId!==user.id||credentials.callId!=='fv_'+room.id)throw Error('Wrong host credentials');
          client=makeClient(credentials,user);
          call=client.call('livestream',credentials.callId);
          await call.getOrCreate({data:{members:[{user_id:user.id,role:'host'}]}});assertActive();
          await call.camera.enable();await call.microphone.enable();assertActive();
          await call.join({create:false});assertActive();
          attemptedLive=true;await call.goLive();live=true;assertActive();
          timer=scheduler.setInterval(()=>{
            if(cancelled||!live||heartbeat)return;
            heartbeat=roomData.heartbeat(room,controller.signal).catch(error=>{
              if(!cancelled){onError(error);void this.stop().catch(()=>{});}
            }).finally(()=>{heartbeat=null;});
          },15000);
          onJoined({room,client,call});
        }catch(error){
          try{await release();}catch(cleanupError){if(!cancelled)onError(cleanupError);}
          if(!cancelled)onError(error);
        }
      })();
      return started;
    },
    stop(){
      if(stopping)return stopping;
      cancelled=true;controller.abort();
      stopping=(async()=>{
        await started;
        await release();
        onEnded();
      })().catch(error=>{onError(error);throw error;}).finally(()=>{stopping=null;});
      return stopping;
    }
  };
}
