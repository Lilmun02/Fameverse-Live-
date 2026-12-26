// Independent viewer lifecycle; callers never create a missing live room.
export function createViewerTransport({getCredentials,makeClient,room,user,onJoined,onError}){
  let cancelled=false,client=null,call=null,started=null,disposed=null,cleanupFailure=null;
  async function release(){
    let error;
    if(call){try{await call.leave();}catch(e){error=e;}call=null;}
    if(client){try{await client.disconnectUser();}catch(e){error??=e;}client=null;}
    if(error)throw error;
  }
  const controller=new AbortController();
  return {
    start(){
      if(started)return started;
      started=(async()=>{
        try{
          const credentials=await getCredentials(controller.signal);
          if(cancelled)return;
          if(credentials.userId!==user.id||credentials.callId!=='fv_'+room.id)throw Error('Wrong live credentials');
          client=makeClient(credentials,user);
          call=client.call('livestream',credentials.callId);
          // Join with both publishing devices disabled. Never request viewer media.
          await call.camera.disable();
          await call.microphone.disable();
          if(cancelled)return;
          await call.join({create:false});
          if(!cancelled)onJoined({client,call});
        }catch(error){
          try{await release();}catch(cleanupError){cleanupFailure=cleanupError;if(!cancelled)onError(cleanupError);return;}
          if(!cancelled)onError(error);
        }
      })();
      return started;
    },
    dispose(){
      if(disposed)return disposed;
      cancelled=true;controller.abort();
      disposed=(async()=>{await started;if(cleanupFailure)throw cleanupFailure;await release();})();
      return disposed;
    }
  };
}
