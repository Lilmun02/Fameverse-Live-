// Stream assigns event.user; never use IDs embedded in untrusted custom payloads as sender.
const guestEvents=new Set(['cohost-request','cohost-invite-accepted','cohost-invite-declined','cohost-active','cohost-source-left','cohost-state-request']);
const hostEvents=new Set(['cohost-invite','cohost-approved','cohost-decline','cohost-invite-cancelled','cohost-ended','cohost-state']);
export function parseCohostEvent(event,{callCid,hostId,now=Date.now()}){
  const actor=event?.user?.id,payload=event?.custom;
  if(event?.type!=='custom'||event.call_cid!==callCid||typeof actor!=='string'||!actor||!payload||typeof payload.target!=='string'||!payload.target||typeof payload.exchangeId!=='string'||!payload.exchangeId||payload.exchangeId.length>80)return null;
  const sent=Date.parse(event.created_at);
  if(!Number.isFinite(sent)||sent<now-60000||sent>now+10000)return null;
  if(hostEvents.has(payload.type)){
    if(actor!==hostId||payload.target===hostId)return null;
  }else if(guestEvents.has(payload.type)){
    if(actor===hostId||payload.target!==hostId)return null;
  }else return null;
  const cohostId=payload.type==='cohost-state'?payload.cohostId:undefined;
  if(payload.type==='cohost-state'&&(cohostId!==null&&(typeof cohostId!=='string'||!cohostId||cohostId===hostId)))return null;
  return {type:payload.type,actor,target:payload.target,exchangeId:payload.exchangeId,...(payload.type==='cohost-state'?{cohostId}:{})};
}
export function subscribeCohostEvents(call,scope,listener){
  const seen=new Set();
  return call.on('custom',event=>{
    const value=parseCohostEvent(event,scope);
    if(!value)return;
    const key=[value.actor,value.type,value.exchangeId].join(':');
    if(seen.has(key))return;
    seen.add(key);
    if(seen.size>256)seen.delete(seen.values().next().value);
    listener(value);
  });
}
export function sendCohostEvent(call,type,target,exchangeId,cohostId){
  if(!guestEvents.has(type)&&!hostEvents.has(type))throw Error('Unknown co-host event');
  if(typeof target!=='string'||!target||typeof exchangeId!=='string'||!exchangeId||exchangeId.length>80)throw Error('Invalid co-host event');
  return call.sendCustomEvent({type,target,exchangeId,...(type==='cohost-state'?{cohostId:cohostId??null}:{})});
}
