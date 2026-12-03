// Account-scoped alert opt-in. Not device push registration or private Inbox delivery.
export function createAlertPreferences(client,userId){
  async function session(){
    const {data,error}=await client.auth.getSession();
    const current=data?.session;
    if(error||current?.user?.id!==userId||!current.access_token)throw Error('Account changed');
    return current.access_token;
  }
  async function read(query,signal){
    const token=await session();
    if(signal?.aborted)throw Error('Cancelled');
    const response=await query().abortSignal(signal);
    if(signal?.aborted||await session()!==token)throw Error('Account changed');
    if(response.error)throw response.error;
    return response.data;
  }
  function verified(row){
    if(row?.user_id!==userId||typeof row.opted_in!=='boolean')throw Error('Alert preference not verified');
    return row.opted_in;
  }
  return {
    async load(signal){
      const row=await read(()=>client.from('system_alert_preferences').select('user_id,opted_in').eq('user_id',userId).maybeSingle(),signal);
      return row===null?false:verified(row);
    },
    async save(optedIn,signal){
      if(typeof optedIn!=='boolean')throw Error('Invalid preference');
      const row=await read(()=>client.from('system_alert_preferences').upsert({user_id:userId,opted_in:optedIn},{onConflict:'user_id'}).select('user_id,opted_in').single(),signal);
      if(verified(row)!==optedIn)throw Error('Alert preference not verified');
      return optedIn;
    }
  };
}
