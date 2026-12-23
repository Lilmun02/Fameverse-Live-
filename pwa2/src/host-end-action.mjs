// A host end action covers both co-host cleanup and transport shutdown.
// Deduplicate before the first await; a failed attempt must allow an explicit retry.
export function createHostEndAction(){
  let pending=null;
  return {
    busy:()=>pending!==null,
    run(task){
      if(pending)return pending;
      pending=Promise.resolve().then(task).finally(()=>{pending=null;});
      return pending;
    }
  };
}
