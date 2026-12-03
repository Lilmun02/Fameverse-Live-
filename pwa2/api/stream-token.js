// Same-origin PWA-only transport for the existing native stream-token endpoint.
// No service-role credential, token logging, or authorization bypass.
import { publicAuthConfig } from '../src/config.mjs';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const bearer=/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const reply=(status,body)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export function makeStreamTokenHandler({env=process.env,fetchImpl=fetch}={}){
  return async function handler(request){
    if(request.method!=='POST')return reply(405,{error:'method-not-allowed'});
    const config=publicAuthConfig(env);
    if(!config)return reply(503,{error:'stream-not-configured'});
    // Do not turn this route into a cross-origin credential endpoint.
    const origin=request.headers.get('origin');
    if(origin&&origin!==new URL(request.url).origin)return reply(403,{error:'origin-forbidden'});
    const authorization=request.headers.get('authorization')||'';
    if(authorization.length>8192||!bearer.test(authorization))return reply(401,{error:'missing-auth'});
    if(!request.headers.get('content-type')?.toLowerCase().startsWith('application/json'))return reply(415,{error:'invalid-content-type'});
    let body;
    try{
      const raw=await request.text();
      if(raw.length>1024)return reply(413,{error:'request-too-large'});
      body=JSON.parse(raw);
    }catch{return reply(400,{error:'invalid-json'});}
    if(!body||typeof body.room_id!=='string'||!uuid.test(body.room_id)||!['host','viewer'].includes(body.role))return reply(400,{error:'invalid-request'});
    try{
      const upstream=await fetchImpl(config.url+'/functions/v1/stream-token',{
        method:'POST',redirect:'error',
        headers:{authorization,apikey:config.key,'content-type':'application/json'},
        body:JSON.stringify({room_id:body.room_id,role:body.role}),
        signal:AbortSignal.timeout(12000),
      });
      if(!upstream.ok)return reply(upstream.status>=400&&upstream.status<=599?upstream.status:502,{error:'stream-token-rejected'});
      const data=await upstream.json();
      if(!data||typeof data.api_key!=='string'||!data.api_key||typeof data.user_token!=='string'||!data.user_token||
        typeof data.user_id!=='string'||!uuid.test(data.user_id)||data.call_id!=='fv_'+body.room_id||data.role!==body.role)return reply(502,{error:'invalid-stream-token-response'});
      return reply(200,{api_key:data.api_key,user_token:data.user_token,user_id:data.user_id,call_id:data.call_id,role:data.role});
    }catch{return reply(502,{error:'stream-token-unavailable'});}
  };
}
// Vercel's Node runtime selects the Web Request/Response contract using this
// fetch export. A bare default function receives Node req/res instead.
export default {fetch:makeStreamTokenHandler()};
