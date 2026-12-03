// Browser transport shares the native Stream token contract; caller identity must
// remain unchanged before and after token issuance.
export async function issueStreamCredentials({client,userId,roomId,role,signal,fetchImpl=fetch}){
  if(typeof userId!=='string'||!userId||typeof roomId!=='string'||!roomId||!['host','viewer'].includes(role))throw Error('Invalid Stream request');
  async function session(){
    const result=await client.auth.getSession();
    const value=result.data?.session;
    if(result.error||value?.user?.id!==userId||!value.access_token||signal?.aborted)throw Error('Session changed');
    return value.access_token;
  }
  const token=await session();
  const response=await fetchImpl('/api/stream-token',{
    method:'POST',cache:'no-store',credentials:'same-origin',redirect:'error',signal,
    headers:{authorization:'Bearer '+token,'content-type':'application/json'},
    body:JSON.stringify({room_id:roomId,role}),
  });
  if(!response.ok)throw Error('Live credentials unavailable');
  const data=await response.json();
  if(await session()!==token||data?.user_id!==userId||data.call_id!=='fv_'+roomId||data.role!==role||
     typeof data.api_key!=='string'||!data.api_key||typeof data.user_token!=='string'||!data.user_token)throw Error('Invalid Stream credentials');
  return {apiKey:data.api_key,token:data.user_token,userId:data.user_id,callId:data.call_id};
}
