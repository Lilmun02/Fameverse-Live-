import React from 'react';

function Name({id,participants}){
  const participant=participants.find(p=>p.userId===id);
  return <strong>{participant?.name||'Fameverse viewer'}</strong>;
}
export function HostCohostMenu({cohost,participants}){
  const {activeId,exchange,invite,busy,allowed,requests,eligible,invoke}=cohost;
  if(!allowed&&!activeId&&!exchange&&!invite)return null;
  return <section className="fv-cohost-actions" aria-label="Co-host">
    <strong>Co-host</strong>
    {activeId||exchange||invite?<><p><Name id={activeId||exchange?.id||invite?.id} participants={participants}/>{activeId?' · Co-host':' · Pending'}</p><button disabled={busy} onClick={()=>invoke('end')}>{activeId?'End co-host':'Cancel'}</button></>:<>
      {requests.map(request=><div key={request.id}><Name id={request.id} participants={participants}/><button disabled={busy} onClick={()=>invoke('approve',request.id)}>Accept request</button><button disabled={busy} onClick={()=>invoke('decline',request.id)}>Decline</button></div>)}
      {eligible.filter(id=>!requests.some(r=>r.id===id)).map(id=><div key={id}><Name id={id} participants={participants}/><button disabled={busy} onClick={()=>invoke('invite',id)}>Invite to co-host</button></div>)}
      {!eligible.length&&!requests.length&&<p>No eligible viewers yet.</p>}
    </>}
  </section>;
}
export function ViewerCohostMenu({cohost,call}){
  const {invite,exchange,activeId,ownActive,busy,allowed,invoke}=cohost;
  if(ownActive)return <><button disabled={busy} onClick={()=>invoke('end')}>Leave co-host</button></>;
  if(invite)return <><p>Host invited you to co-host. Accepting enables camera and microphone when approved.</p><button disabled={busy||!allowed} onClick={()=>invoke('acceptInvite')}>Accept invitation</button><button disabled={busy} onClick={()=>invoke('declineInvite')}>Decline</button></>;
  if(exchange)return <button disabled={busy} onClick={()=>invoke('end')}>Cancel co-host request</button>;
  return allowed&&!activeId?<button disabled={busy} onClick={()=>invoke('request')}>Request co-host</button>:null;
}
