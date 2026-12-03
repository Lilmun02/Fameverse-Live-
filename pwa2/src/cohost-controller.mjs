import {createCohostHost} from './cohost-host.mjs';
import {createCohostGuest} from './cohost-guest.mjs';
import {subscribeCohostEvents,sendCohostEvent} from './cohost-signaling.mjs';

// One A/B slot, using Stream-authenticated identity and existing server RPCs.
// State messages control presentation only; they never award coins or mission credit.
export function createCohostController({call,room,userId,data,policy,participants,onChange,onError,makeId=()=>crypto.randomUUID(),scheduler=globalThis}){
  const hostId=room.host.id,isHost=userId===hostId;
  const scope={callCid:'livestream:fv_'+room.id,hostId};
  const requests=new Map(),eligible=new Set();
  const controller=new AbortController();
  let invite=null,exchange=null,activeId=null,disposed=false,busy=false,operation=null;
  const send=(type,target,id,guest)=>sendCohostEvent(call,type,target,id,guest);
  const joined=id=>participants().some(p=>p.userId===id);
  const emit=()=>{if(!disposed)onChange({requests:[...requests.values()].filter(r=>joined(r.id)),eligible:[...eligible].filter(joined),invite,activeId,busy,exchange,ownActive:guest?.active??false});};
  const fail=error=>{if(!disposed)onError(error);};
  const host=isHost?createCohostHost({data,call,hostId,notify:(type,id)=>send(type,id,exchange.exchangeId)}):null;
  const guest=isHost?null:createCohostGuest({data,call,userId,hostId,scheduler,onLeaseLost:error=>{if(activeId===userId)activeId=null;emit();fail(error);},notify:(type)=>send(type,hostId,exchange.exchangeId)});
  async function check(){
    if(disposed||await policy(controller.signal)!=='accepted'||controller.signal.aborted)throw Error('Policy acceptance required');
  }
  async function run(action){
    if(disposed||busy)return;
    busy=true;emit();
    operation=(async()=>{try{await action();}catch(error){fail(error);}finally{busy=false;emit();}})();
    try{await operation;}finally{operation=null;}
  }
  async function state(target){
    await send('cohost-state',target,makeId(),activeId);
  }
  async function approve(entry){
    await check();
    if(!joined(entry.id)||activeId||host.pending)throw Error('Co-host unavailable');
    exchange=entry;requests.delete(entry.id);invite=null;
    try{await host.approve(entry.id,controller.signal);}catch(error){if(!host.pending&&!host.active)exchange=null;throw error;}
  }
  async function receive(event){
    if(operation)await operation;
    if(disposed)return;
    if(isHost){
      if(!joined(event.actor))return;
      if(event.type==='cohost-state-request'){if(eligible.size<100||eligible.has(event.actor))eligible.add(event.actor);emit();await state(event.actor);return;}
      if(event.type==='cohost-request'){
        if(eligible.size<100||eligible.has(event.actor))eligible.add(event.actor);
        if(!host.active&&!host.pending&&!invite&&!busy){
          if(!requests.has(event.actor)&&requests.size>=12)return;
          requests.set(event.actor,{id:event.actor,exchangeId:event.exchangeId,startedAt:Date.now()});
          emit();
        }
        return;
      }
      if(event.type==='cohost-invite-accepted'&&invite?.id===event.actor&&invite.exchangeId===event.exchangeId){
        const entry=invite;
        await run(()=>approve(entry));return;
      }
      if(event.type==='cohost-invite-declined'&&invite?.id===event.actor&&invite.exchangeId===event.exchangeId){invite=null;emit();return;}
      if(event.type==='cohost-active'&&exchange?.id===event.actor&&exchange.exchangeId===event.exchangeId&&host.confirm(event.actor)){
        activeId=event.actor;emit();await state(event.actor);return;
      }
      if(event.type==='cohost-source-left'){
        if(requests.get(event.actor)?.exchangeId===event.exchangeId){requests.delete(event.actor);emit();}
        if(exchange?.id===event.actor&&exchange.exchangeId===event.exchangeId)await run(endHost);
        return;
      }
      return;
    }
    if(event.type==='cohost-state'){
      // Host-authenticated presentation only; ignore IDs outside the current call.
      if(event.cohostId===null||joined(event.cohostId)||event.cohostId===userId){activeId=event.cohostId;emit();}
      return;
    }
    if(event.type==='cohost-ended'){
      if(activeId===event.target){activeId=null;emit();}
      if(event.target===userId&&exchange?.exchangeId===event.exchangeId){await run(async()=>{if(guest.active)await guest.leave();else guest.decline();exchange=null;invite=null;});}
      return;
    }
    if(event.target!==userId)return;
    if(event.type==='cohost-invite'&&!exchange&&!guest.active){invite={id:hostId,exchangeId:event.exchangeId};emit();return;}
    if(event.type==='cohost-invite-cancelled'&&invite?.exchangeId===event.exchangeId){invite=null;emit();return;}
    if(event.type==='cohost-decline'&&exchange?.exchangeId===event.exchangeId){guest.decline();exchange=null;emit();return;}
    if(event.type==='cohost-approved'&&exchange?.exchangeId===event.exchangeId){
      await run(async()=>{await check();if(await guest.accept(event.actor,userId,controller.signal)){activeId=userId;emit();}});return;
    }
  }
  // Serialize signaling delivery so immediate guest replies cannot be lost.
  let queue=Promise.resolve();
  const unsubscribe=subscribeCohostEvents(call,scope,event=>{queue=queue.then(()=>receive(event)).catch(fail);});
  const timer=scheduler.setInterval(()=>{
    if(disposed||busy)return;
    if(!isHost){if(exchange&&!guest.active&&Date.now()-exchange.startedAt>60000)void run(cancelGuest);return;}
    for(const [id,entry] of requests)if(!joined(id)||Date.now()-entry.startedAt>60000)requests.delete(id);
    for(const id of eligible)if(!joined(id))eligible.delete(id);
    emit();
    if(activeId&&!joined(activeId))void run(endHost);
    else if(exchange&&!activeId&&Date.now()-exchange.startedAt>60000)void run(endHost);
    else if(invite&&Date.now()-invite.startedAt>60000)void run(cancelInvite);
  },5000);
  async function endHost(){
    await host.end();activeId=null;exchange=null;invite=null;emit();
  }
  async function cancelGuest(){
    if(!exchange)return;
    const current=exchange;
    guest.decline();exchange=null;
    await send('cohost-source-left',hostId,current.exchangeId);
  }
  async function cancelInvite(){
    const current=invite;if(!current)return;
    await send('cohost-invite-cancelled',current.id,current.exchangeId);
    invite=null;
  }
  return {
    start(){if(!isHost)void send('cohost-state-request',hostId,makeId()).catch(fail);emit();},
    request(){if(isHost||exchange||invite||activeId)return;return run(async()=>{
      await check();exchange={id:hostId,exchangeId:makeId(),startedAt:Date.now()};guest.consent();
      try{await send('cohost-request',hostId,exchange.exchangeId);}catch(error){guest.decline();exchange=null;throw error;}
    });},
    invite(id){if(!isHost||activeId||exchange||invite||!eligible.has(id)||!joined(id))return;return run(async()=>{
      await check();invite={id,exchangeId:makeId(),startedAt:Date.now()};
      try{await send('cohost-invite',id,invite.exchangeId);}catch(error){invite=null;throw error;}
    });},
    acceptInvite(){if(isHost||!invite||exchange)return;return run(async()=>{
      await check();exchange={...invite,startedAt:Date.now()};invite=null;guest.consent();
      try{await send('cohost-invite-accepted',hostId,exchange.exchangeId);}catch(error){guest.decline();exchange=null;throw error;}
    });},
    declineInvite(){if(isHost||!invite)return;return run(async()=>{await send('cohost-invite-declined',hostId,invite.exchangeId);invite=null;});},
    approve(id){if(!isHost||!requests.has(id)||exchange||invite)return;return run(()=>approve({...requests.get(id),startedAt:Date.now()}));},
    decline(id){if(!isHost||!requests.has(id))return;return run(async()=>{const entry=requests.get(id);await send('cohost-decline',id,entry.exchangeId);requests.delete(id);});},
    end(){return run(isHost?async()=>invite?cancelInvite():endHost():async()=>{
      if(exchange){if(guest.active){await guest.leave();exchange=null;}else await cancelGuest();}
      activeId=null;invite=null;
    });},
    async dispose(){
      if(disposed)return;
      disposed=true;controller.abort();unsubscribe();scheduler.clearInterval(timer);
      if(operation)await operation.catch(()=>{});
      if(isHost&&exchange){try{await host.end();}catch{}}
      else if(!isHost&&exchange){try{if(guest.active)await guest.leave();else guest.decline();}catch{}}
    }
  };
}
