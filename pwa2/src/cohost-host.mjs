// Single approved A/B session: the existing server contract has one co-host per room.
export function createCohostHost({data,call,hostId,notify}){
  let pending=null,active=null,busy=false,granted=false;
  const capabilities=['send-audio','send-video'];
  async function rollback(id){
    let error;
    try{await call.revokePermissions(id,capabilities);}catch(e){error=e;}
    try{await data.clear(new AbortController().signal);}catch(e){error??=e;}
    if(error)throw error;
  }
  return {
    get active(){return active;},
    get pending(){return pending;},
    async approve(id,signal){
      if(busy||active||pending||!id||id===hostId)throw Error('Co-host slot unavailable');
      busy=true;pending=id;
      let prepared=false;
      try{
        await data.prepare(id,signal);prepared=true;
        await call.grantPermissions(id,capabilities);granted=true;
        if(signal.aborted)throw Error('Cancelled');
        await notify('cohost-approved',id);
      }catch(error){
        if(prepared){try{await rollback(id);}catch{throw Error('Co-host cleanup must be retried');}}
        pending=null;active=null;granted=false;throw error;
      }finally{busy=false;}
    },
    confirm(senderId){
      // Sender must be authenticated by the signaling transport, not payload fields.
      if(!granted||!pending||senderId!==pending)return false;
      active=pending;pending=null;return true;
    },
    async end(){
      if(busy)throw Error('Co-host operation in progress');
      const id=active||pending;
      if(!id)return;
      busy=true;
      try{await rollback(id);active=null;pending=null;granted=false;await notify('cohost-ended',id);}
      finally{busy=false;}
    }
  };
}
