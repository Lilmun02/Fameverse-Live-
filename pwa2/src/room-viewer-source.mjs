// Read Stream's server-maintained session counts without joining any call.
// Supabase's active-room list remains the authoritative listing.
export async function queryRoomViewerCounts({rooms,issue,makeClient,signal}){
  const ids=[...new Set(rooms.map(r=>r.id).filter(id=>typeof id==='string'&&id))];
  const counts={};
  if(!ids.length||signal?.aborted)return counts;
  let sdk;
  try{
    const credentials=await issue(ids[0],signal);
    if(signal?.aborted)return counts;
    sdk=makeClient(credentials);
    for(let i=0;i<ids.length;i+=25){
      if(signal?.aborted)return {};
      const group=ids.slice(i,i+25),allowed=new Set(group.map(id=>'livestream:fv_'+id));
      const result=await sdk.queryCalls({filter_conditions:{cid:{$in:[...allowed]},ongoing:true,backstage:false},limit:25,watch:false});
      if(signal?.aborted)return {};
      for(const call of result.calls||[]){
        if(!allowed.has(call.cid))continue;
        const count=call.state?.session?.participants_count_by_role?.user;
        if(Number.isSafeInteger(count)&&count>=0)counts[call.cid.slice('livestream:fv_'.length)]=count;
      }
    }
  }catch{
    // Unavailable permissions or transport must never hide the room or invent views.
  }finally{
    if(sdk)try{await sdk.disconnectUser();}catch{}
  }
  return signal?.aborted?{}:counts;
}
