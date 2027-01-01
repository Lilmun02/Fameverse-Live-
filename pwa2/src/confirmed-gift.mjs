// Called only after the wallet response has been confirmed. Never resend a charge.
export async function presentConfirmedGift({signal,profile,fallback,event,enqueue,broadcast,timeout=1200}){
  if(signal.aborted)return;
  let timer,finish;
  const deadline=new Promise(resolve=>{
    finish=()=>resolve(null);
    timer=setTimeout(finish,timeout);
    signal.addEventListener('abort',finish,{once:true});
  });
  let sender=fallback||'Viewer';
  try{
    const person=await Promise.race([deadline,Promise.resolve().then(profile)]);
    sender=person?.name||sender;
  }catch{
    // Keep the room identity if profile lookup fails.
  }finally{
    clearTimeout(timer);
    signal.removeEventListener('abort',finish);
  }
  if(signal.aborted)return;
  const payload={...event,sender};
  enqueue(payload);
  // A disconnected channel cannot reverse an accepted gift.
  void Promise.resolve().then(()=>signal.aborted?undefined:broadcast(payload)).catch(()=>{});
}
