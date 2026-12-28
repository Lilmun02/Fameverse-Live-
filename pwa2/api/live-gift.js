import {publicAuthConfig} from '../src/config.mjs';
import {giftQuantity} from '../src/live-gift-quantity.mjs';
import {isCeoAccount} from '../src/ceo-accounts.mjs';
import {normalizeGiftCatalog,giftTrayMediaCatalog} from '../src/live-gifts-data.mjs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const response=(status,body)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
export function makeLiveGiftHandler({env=process.env,fetchImpl=fetch}={}){
 return async req=>{
  if(req.method!=='POST')return response(405,{error:'Method not allowed'});
  const config=publicAuthConfig(env),authorization=req.headers.get('authorization')||'';
  if(!config)return response(503,{error:'Gifts unavailable'});
  if(req.headers.get('origin')&&req.headers.get('origin')!==new URL(req.url).origin)return response(403,{error:'Origin forbidden'});
  if(!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(authorization)||authorization.length>8192)return response(401,{error:'Sign in required'});
  const headers={authorization,apikey:config.key,'content-type':'application/json'};
  const request=(path,body)=>fetchImpl(config.url+path,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined,redirect:'error',signal:AbortSignal.timeout(12000)});
  try{
   const raw=await req.text();if(raw.length>1024)return response(400,{error:'Invalid gift'});
   const {p_room_id,p_gift_id,p_quantity,p_recipient_user_id}=JSON.parse(raw);
   if(!uuid.test(p_room_id)||typeof p_gift_id!=='string'||!p_gift_id||p_gift_id.length>128||typeof p_quantity!=='number'||giftQuantity(p_quantity)===null||p_recipient_user_id!==undefined&&!uuid.test(p_recipient_user_id))return response(400,{error:'Invalid gift'});
   const auth=await request('/auth/v1/user');
   if(!auth.ok)return response(401,{error:'Sign in required'});
   const actor=(await auth.json()).id;
   if(!uuid.test(actor))return response(401,{error:'Sign in required'});
   const role=await request('/rest/v1/account_roles?select=role&user_id=eq.'+actor);
   if(!role.ok)return response(403,{error:'Gift sending restricted'});
   const roles=await role.json();
   if(!Array.isArray(roles))return response(403,{error:'Gift sending restricted'});
   const staff=roles.some(r=>['owner','admin'].includes(r.role));
   const ceo=isCeoAccount(actor);
   // Keep CEO testing private; ordinary eligible participants use the funded RPC.
   if(ceo!==staff)return response(403,{error:'Gift sending restricted'});
   const policy=await request('/rest/v1/rpc/get_my_fameverse_policy_status',{p_policy_version:'2026-10'});
   if(!policy.ok||!(await policy.json()).some(r=>r.user_id===actor&&r.decision==='accepted'&&r.policy_version==='2026-10'))return response(403,{error:'Policy required'});
   // Derive preview eligibility from the active room on the server; never trust a client QA flag.
   const room=await request('/rest/v1/live_rooms?select=id,host_user_id,status,ended_at&id=eq.'+p_room_id);
   if(!room.ok)return response(409,{error:'Live room unavailable'});
   const rows=await room.json(),live=rows.length===1?rows[0]:null;
   if(live?.id!==p_room_id||live.status!=='live'||live.ended_at)return response(409,{error:'Live room unavailable'});
   const recipient=p_recipient_user_id||live.host_user_id;
   const self=recipient===actor;
   if(self&&(!ceo||live.host_user_id!==actor))return response(403,{error:'Only CEO hosts may test their own gifts'});
   // Ignore any client-supplied media flags. Re-check the current active
   // catalog with the same authenticated session before either gift RPC.
   const catalog=await request('/rest/v1/rpc/get_fameverse_gift_catalog',{});
   if(!catalog.ok)return response(503,{error:'Gift catalog unavailable'});
   const gifts=giftTrayMediaCatalog(normalizeGiftCatalog(await catalog.json()));
   if(!gifts.some(g=>g.id===p_gift_id))return response(409,{error:'Gift no longer available'});
   const result=await request('/rest/v1/rpc/'+(self?'record_beta_gift':'send_fameverse_gift'),{p_room_id,p_gift_id,p_quantity,...(!self&&p_recipient_user_id?{p_recipient_user_id}:{})});
   return response(result.ok?200:409,result.ok?await result.json():{error:'Gift not confirmed'});
  }catch{return response(409,{error:'Gift not confirmed'});}
 };
}
export default {fetch:makeLiveGiftHandler()};
