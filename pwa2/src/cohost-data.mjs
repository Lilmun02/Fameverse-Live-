// Existing native co-host RPCs. No table grants, new RPCs or payment mutations.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function createCohostData({client,userId,room,policy}){
  if(!uuid.test(userId)||!uuid.test(room?.id)||!uuid.test(room?.host?.id))throw Error('Invalid live identity');
  const isHost=userId===room.host.id;
  async function session(signal){
    if(signal?.aborted)throw Error('Cancelled');
    const {data,error}=await client.auth.getSession();
    if(error||data?.session?.user?.id!==userId||!data.session.access_token)throw Error('Session changed');
    return data.session.access_token;
  }
  async function rpc(name,args,signal,{accepted=false}={}){
    const token=await session(signal);
    if(accepted&&await policy(signal)!=='accepted')throw Error('Policy acceptance required');
    if(await session(signal)!==token)throw Error('Session changed');
    const result=await client.rpc(name,{p_room_id:room.id,...args}).abortSignal(signal);
    if(result.error)throw result.error;
    if(await session(signal)!==token)throw Error('Session changed');
    return result.data;
  }
  return {
    prepare(cohostId,signal){
      if(!isHost||!uuid.test(cohostId)||cohostId===userId)throw Error('Invalid host approval');
      return rpc('prepare_fameverse_live_cohost',{p_cohost_user_id:cohostId},signal,{accepted:true});
    },
    activate(signal){
      if(isHost)throw Error('Host cannot activate a co-host session');
      return rpc('activate_fameverse_live_cohost',{},signal,{accepted:true});
    },
    renew(signal){
      if(isHost)throw Error('Host cannot renew a co-host session');
      return rpc('renew_fameverse_live_cohost',{},signal,{accepted:true});
    },
    clear(signal){
      // Cleanup must remain available even when policy acceptance changes.
      return rpc('clear_fameverse_live_cohost',{},signal);
    },
    async coins(cohostId,signal){
      if(!uuid.test(cohostId)||cohostId===room.host.id)throw Error('Invalid co-host');
      const value=await rpc('get_fameverse_cohost_gift_coins',{p_cohost_user_id:cohostId},signal);
      const count=typeof value==='string'&&/^\d+$/.test(value)?Number(value):value;
      if(!Number.isSafeInteger(count)||count<0)throw Error('Unverified co-host coin count');
      return count;
    }
  };
}
