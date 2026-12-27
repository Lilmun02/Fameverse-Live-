// A denied permission is authoritative. Unsupported or prompt status is not a
// grant: only the SDK capture can request access. Never open a preflight stream.
async function checkDevicePermission(name,browser){
  let result;
  try{result=await browser?.permissions?.query({name});}catch{return;}
  if(result?.state==='denied')throw Object.assign(Error((name==='camera'?'Camera':'Microphone')+' permission denied'),{name:'NotAllowedError'});
}
export async function checkCapturePermission(browser=globalThis.navigator){
  for(const name of ['camera','microphone'])await checkDevicePermission(name,browser);
}
export async function toggleCaptureDevice(manager,kind,enabled,browser=globalThis.navigator,toggle=()=>manager.toggle()){
  if(!enabled)await checkDevicePermission(kind,browser);
  return toggle();
}
export async function flipCaptureCamera(manager,enabled,browser=globalThis.navigator,flip=()=>manager.flip()){
  // SDK flip() restarts capture even if the camera was turned off.
  if(!enabled)return manager.selectDirection(manager.state.direction==='front'?'back':'front',{enableCamera:false});
  await checkDevicePermission('camera',browser);
  return flip();
}
// Validate SDK-owned capture, not a second getUserMedia stream.
export function hasLiveTrack(stream,kind){
  return Boolean(stream?.getTracks?.().some(track=>track.kind===kind&&track.readyState==='live'&&track.enabled));
}
export function assertLiveCapture(call){
  if(!hasLiveTrack(call.camera?.state?.mediaStream,'video'))throw Error('Camera track unavailable');
  if(!hasLiveTrack(call.microphone?.state?.mediaStream,'audio'))throw Error('Microphone track unavailable');
}
export const startupLabels={
  permission:'Checking camera and microphone…',
  room:'Preparing your live room…',
  credentials:'Connecting to live service…',
  create:'Preparing the broadcast…',
  media:'Starting camera and microphone…',
  join:'Joining the broadcast…',
  capture:'Verifying camera and microphone…',
  publish:'Starting your live…'
};
export function startupFailure(phase){
  if(phase==='permission'||phase==='media'||phase==='capture')return 'Camera or microphone could not start. Check browser permissions and try again.';
  if(phase==='room')return 'Live room could not open. Check whether another live is active and try again.';
  if(phase==='credentials')return 'Live service credentials could not be verified. Try again.';
  return 'Live connection could not start. Return to setup and retry.';
}

// Bound the pre-publication render gate to the same transport lifetime. No new capture.
export function waitForCameraFrame(signal,show,{timeout=10000,scheduler=globalThis}={}){
  return new Promise((resolve,reject)=>{
    if(signal.aborted){reject(Error('Broadcast cancelled'));return;}
    let done=false;
    const finish=error=>{
      if(done)return;done=true;scheduler.clearTimeout(timer);
      signal.removeEventListener('abort',abort);
      if(error)reject(error);else resolve();
    };
    const abort=()=>finish(Error('Broadcast cancelled'));
    const timer=scheduler.setTimeout(()=>finish(Error('Camera preview unavailable')),timeout);
    signal.addEventListener('abort',abort,{once:true});
    try{show(()=>finish());}catch(error){finish(error);}
  });
}
