// Serialize replacement of a transport, including StrictMode setup/cleanup replay.
// A failed cleanup blocks a new transport; it never permits two live sessions.
export function createLiveTransitionGate(){
  let previous=Promise.resolve();
  return {
    enter({start,stop,onBlocked=()=>{}}){
      const before=previous;
      let cancelled=false,launched=false,cleanup=null;
      const opening=before.then(()=>{
        if(cancelled)return;
        launched=true;
        return start();
      });
      void opening.catch(error=>{if(!cancelled)onBlocked(error);});
      return ()=>{
        if(cleanup)return cleanup;
        cancelled=true;
        // Stop immediately if startup began: the transport aborts its own
        // pending credential request and cleans up partially acquired resources.
        cleanup=launched?Promise.resolve().then(stop):before;
        previous=cleanup;
        void cleanup.catch(()=>{});
        return cleanup;
      };
    }
  };
}
