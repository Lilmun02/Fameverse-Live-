// Native live_rooms contract; no automatic termination of another active device.
export function createHostRoomData({client,userId,policy,clock=()=>new Date()}){
  async function assertAccount(signal){
    const {data,error}=await client.auth.getSession();
    if(error||data?.session?.user?.id!==userId||!data.session.access_token||signal?.aborted)throw Object.assign(Error('Session changed'),{code:'LIVE_ACCOUNT_CHANGED'});
  }
  async function run(query,signal){
    await assertAccount(signal);
    const response=await query().abortSignal(signal);
    await assertAccount(signal);
    if(response.error)throw response.error;
    return response.data;
  }
  async function requirePolicy(signal){
    if(await policy(signal)!=='accepted')throw Error('Current policy acceptance required');
  }
  return {
    async open({title,goal,profile,wishlist=[]},signal){
      if(!Array.isArray(wishlist)||wishlist.length>10||new Set(wishlist).size!==wishlist.length||
        wishlist.some(id=>typeof id!=='string'||!id.trim()))throw Error('Invalid gift wishlist');
      if(profile?.id!==userId||typeof title!=='string'||!title.trim()||title.trim().length>80||typeof goal!=='string'||goal.trim().length>60)throw Error('Invalid live draft');
      await requirePolicy(signal);
      const now=clock(),time=now.toISOString();
      const active=await run(()=>client.from('live_rooms').select('id').eq('host_user_id',userId).eq('status','live').gte('heartbeat_at',new Date(now.getTime()-45000).toISOString()).limit(1),signal);
      if(!Array.isArray(active)||active.length)throw Error('An active live already exists');
      await requirePolicy(signal);
      // Existing unique index permits only one live row per host. Reap only expired
      // rows, with the cutoff repeated in the update to avoid ending a refreshed room.
      await run(()=>client.from('live_rooms').update({status:'ended',ended_at:time,updated_at:time}).eq('host_user_id',userId).eq('status','live').lt('heartbeat_at',new Date(now.getTime()-45000).toISOString()),signal);
      await requirePolicy(signal);
      const id=crypto.randomUUID();
      try{
        const row=await run(()=>client.from('live_rooms').insert({id,host_user_id:userId,title:title.trim(),goal:goal.trim(),wishlist_gift_ids:wishlist,status:'live',started_at:time,heartbeat_at:time,updated_at:time}).select('id,host_user_id,title,goal').single(),signal);
        if(row?.id!==id||row.host_user_id!==userId)throw Error('Room creation not verified');
        return {id,title:row.title,goal:row.goal,host:profile};
      }catch(error){
        // A cancelled response may still have committed the insert. Close only our generated ID.
        try{await this.end({id},new AbortController().signal);}catch{}
        throw error;
      }
    },
    async heartbeat(room,signal){
      const time=clock().toISOString();
      const row=await run(()=>client.from('live_rooms').update({heartbeat_at:time,updated_at:time}).eq('id',room.id).eq('host_user_id',userId).eq('status','live').select('id,host_user_id').maybeSingle(),signal);
      if(row?.id!==room.id||row.host_user_id!==userId)throw Object.assign(Error('Live room no longer active'),{code:'LIVE_ROOM_INACTIVE'});
    },
    async end(room,signal){
      const time=clock().toISOString();
      await run(()=>client.from('live_rooms').update({status:'ended',ended_at:time,heartbeat_at:time,updated_at:time}).eq('id',room.id).eq('host_user_id',userId).eq('status','live'),signal);
    }
  };
}
