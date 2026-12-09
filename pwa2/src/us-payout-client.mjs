export async function payoutAction(client,userId,body,signal,fetchImpl=fetch){
 async function session(){
  const {data,error}=await client.auth.getSession();
  if(error||signal?.aborted||data?.session?.user?.id!==userId||!data.session.access_token)throw Error('Session changed');
  return data.session.access_token;
 }
 const token=await session();
 const response=await fetchImpl('/api/us-payout',{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',signal,
  headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(body)});
 const result=await response.json();
 if(await session()!==token)throw Error('Session changed');
 if(!response.ok)throw Error(typeof result.error==='string'?result.error:'Payout unavailable');
 return result;
}
