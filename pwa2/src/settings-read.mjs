// Bound requests without interpreting a timeout as empty data or retrying a write.
// Parent cancellation prevents a stale section or a different account being updated.
export const SETTINGS_READ_TIMEOUT_MS=10000;
export function boundedSettingsRequest(load,parentSignal,timeout=SETTINGS_READ_TIMEOUT_MS){
  return new Promise((resolve,reject)=>{
    const controller=new AbortController();
    let settled=false,timer;
    function finish(error,value){
      if(settled)return;
      settled=true;clearTimeout(timer);
      parentSignal?.removeEventListener('abort',cancel);
      if(error){controller.abort();reject(error);}else resolve(value);
    }
    function cancel(){finish(Error('Request cancelled'));}
    if(parentSignal?.aborted){cancel();return;}
    parentSignal?.addEventListener('abort',cancel,{once:true});
    timer=setTimeout(()=>finish(Error('Request timed out')),timeout);
    Promise.resolve().then(()=>load(controller.signal)).then(value=>finish(null,value),error=>finish(error||Error('Request failed')));
  });
}

// Reads may be retried by the existing control. Writes require a fresh verified read.
export const boundedSettingsRead=boundedSettingsRequest;
