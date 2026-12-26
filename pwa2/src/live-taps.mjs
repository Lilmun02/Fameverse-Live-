// Existing native batch RPC remains authoritative for classification and totals.
export function createTapQueue({submit,onTotal,onError=()=>{},now=()=>performance.now(),makeId=()=>crypto.randomUUID()}){
  let buffer=[],queue=[],draining=null,closed=false,discarded=false;
  function enqueue(){
    if(!buffer.length)return;
    const first=buffer[0];queue.push({id:'tap-'+makeId(),times:buffer.map(t=>t-first)});buffer=[];
  }
  function flush(){
    if(discarded)return draining||Promise.resolve();
    enqueue();
    if(draining)return draining;
    draining=(async()=>{
      while(queue.length&&!discarded){
        const batch=queue[0];
        try{
          const result=await submit(batch);
          queue.shift();
          if(!closed)onTotal(result.total);
          if(result.classification==='rejected')break;
        }catch(error){if(!closed)onError(error);break;}
      }
    })().finally(()=>{draining=null;});
    return draining;
  }
  return {
    tap(){
      if(closed||queue.length>=20)return false;
      buffer.push(now());
      if(buffer.length===100)void flush();
      return true;
    },
    flush,
    async close({discardPending=false}={}){
      closed=true;
      if(discardPending){discarded=true;buffer=[];queue=[];await draining;return;}
      await flush();if(queue.length)await flush();buffer=[];queue=[];
    }
  };
}
export function normalizeTapReceipt(raw){
  const row=Array.isArray(raw)?raw[0]:raw;
  const value=row?.total_raw_taps;
  const total=typeof value==='string'&&/^\d+$/.test(value)?Number(value):value;
  if(!Number.isSafeInteger(total)||total<0||typeof row?.classification!=='string')throw Error('Invalid tap receipt');
  return {total,classification:row.classification};
}
