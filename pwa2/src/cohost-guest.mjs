import {checkCapturePermission} from './host-capture.mjs';
// Explicit guest consent is required before enabling camera or microphone.
export function createCohostGuest({data,call,userId,hostId,notify,scheduler=globalThis,onLeaseLost=()=>{}}){
  let consent=false,active=false,busy=false,timer=null,renewing=null,stopping=null;
  async function stopMedia(){
    const results=await Promise.allSettled([call.camera.disable(),call.microphone.disable()]);
    if(results.some(r=>r.status==='rejected'))throw Error('Co-host media cleanup failed');
  }
  async function leave(){
    if(stopping)return stopping;
    consent=false;
    if(timer!==null){scheduler.clearInterval(timer);timer=null;}
    stopping=(async()=>{
      if(renewing)await renewing.catch(()=>{});
      let error;
      try{await stopMedia();}catch(e){error=e;}
      try{await data.clear(new AbortController().signal);}catch(e){error??=e;}
      active=false;
      try{await notify('cohost-source-left',userId);}catch(e){error??=e;}
      if(error)throw error;
    })().finally(()=>{stopping=null;});
    return stopping;
  }
  return {
    get active(){return active;},
    consent(){if(!busy&&!active&&!stopping)consent=true;},
    decline(){consent=false;},
    async accept(sender,target,signal){
      if(sender!==hostId||target!==userId||!consent||busy||active||stopping)return false;
      busy=true;
      try{
        if(signal.aborted)throw Error('Cancelled');
        await checkCapturePermission();
        if(signal.aborted||!consent)throw Error('Cancelled');
        await call.camera.enable();
        if(signal.aborted||!consent)throw Error('Cancelled');
        await call.microphone.enable();
        if(signal.aborted||!consent)throw Error('Cancelled');
        await data.activate(signal);
        if(signal.aborted||!consent)throw Error('Cancelled');
        active=true;
        await notify('cohost-active',userId);
        timer=scheduler.setInterval(()=>{
          if(!active||renewing||stopping)return;
          renewing=data.renew(signal).catch(error=>{
            // Schedule cleanup after the renewal promise settles; avoid self-wait.
            active=false;
            onLeaseLost(error);
          }).finally(()=>{
            renewing=null;
            if(!active)void leave().catch(onLeaseLost);
          });
        },20000);
        return true;
      }catch(error){
        await leave().catch(onLeaseLost);
        throw error;
      }finally{busy=false;}
    },
    leave
  };
}
