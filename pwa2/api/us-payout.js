import {publicAuthConfig} from '../src/config.mjs';
const json=(status,body)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export function makeUSPayoutProxy({env=process.env,fetchImpl=fetch}={}){
 return async req=>{
  if(req.method!=='POST')return json(405,{error:'Method not allowed'});
  const config=publicAuthConfig(env);
  if(!config)return json(503,{error:'Payouts unavailable'});
  if(req.headers.get('origin')&&req.headers.get('origin')!==new URL(req.url).origin)return json(403,{error:'Origin forbidden'});
  const token=req.headers.get('authorization')||'';
  if(token.length>8192||!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token))return json(401,{error:'Sign in required'});
  if(!req.headers.get('content-type')?.startsWith('application/json'))return json(415,{error:'Invalid content type'});
  try{
   const body=await req.text();
   if(body.length>1024)return json(413,{error:'Invalid request'});
   let input;try{input=JSON.parse(body);}catch{return json(400,{error:'Invalid request'});}
   // CEO canceled the treasury test. Only the existing ordinary contract may
   // pass through the PWA proxy; provider-side eligibility stays authoritative.
   if(!['status','onboard','withdraw','reconcile'].includes(input?.action))return json(403,{error:'Payout action unavailable'});
   const upstream=await fetchImpl(config.url+'/functions/v1/stripe-us-payout',{
    method:'POST',headers:{authorization:token,apikey:config.key,'content-type':'application/json'},body,redirect:'error',signal:AbortSignal.timeout(25000)
   });
   const value=await upstream.json();
   return json(upstream.ok?200:upstream.status>=400&&upstream.status<=599?upstream.status:502,value);
  }catch{return json(502,{error:'Payout request not confirmed. Check status before repeating.'});}
 };
}
export default {fetch:makeUSPayoutProxy()};
