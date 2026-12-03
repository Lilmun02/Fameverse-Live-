// Local camera preview only. No room creation, publishing or microphone access.
export function createLocalCameraPreview({getMedia,onStream,onError}){
  let active=true,stream=null,pending=null;
  return {
    start(){
      if(!active)return Promise.resolve();
      if(stream)return Promise.resolve();
      if(pending)return pending;
      pending=(async()=>{
        try{
          const result=await getMedia({video:{facingMode:{ideal:'user'},width:{ideal:720},height:{ideal:1280},aspectRatio:{ideal:9/16}},audio:false});
          if(!active){result.getTracks().forEach(track=>track.stop());return;}
          stream=result;onStream(result);
        }catch(error){if(active)onError(error);}
        finally{pending=null;}
      })();
      return pending;
    },
    dispose(){
      active=false;
      stream?.getTracks().forEach(track=>track.stop());
      stream=null;
    }
  };
}
