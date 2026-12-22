import {createLivePayoutEndpoint} from './stripe-us-payout-endpoint.mjs';
const origin='https://fameverse-pwa.vercel.app';
const cors={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin','Cache-Control':'no-store'};
let endpoint: ReturnType<typeof createLivePayoutEndpoint> | undefined;
function handler(){
 if(endpoint)return endpoint;
 const key=(Deno.env.get('STRIPE_LIVE_SECRET_KEY')??'').trim();
 if(!/^(?:sk|rk)_live_[A-Za-z0-9]+$/.test(key)){
  console.error('Payout credential missing or invalid live format');
  throw Error('Payout configuration unavailable');
 }
 endpoint=createLivePayoutEndpoint({...Deno.env.toObject(),STRIPE_LIVE_SECRET_KEY:key,FV_US_PAYOUT_ENABLED:'true',FV_OWNER_TEST_ENABLED:'true',FV_US_PAYOUT_RETURN_URL:origin+'/'});
 return endpoint;
}
Deno.serve(async(req:Request)=>{
 const from=req.headers.get('origin');
 if(from&&from!==origin)return Response.json({error:'Origin forbidden'},{status:403});
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
 if(req.method!=='POST')return Response.json({error:'Method not allowed'},{status:405,headers:cors});
 let action;
 try{const raw=await req.clone().text();if(raw.length>1024)throw Error();action=JSON.parse(raw)?.action;}catch{return Response.json({error:'Invalid request'},{status:400,headers:cors});}
 if(!['status','onboard','owner_test_status','owner_test_withdraw','owner_test_reconcile'].includes(action))return Response.json({error:'Withdrawals are not enabled'},{status:403,headers:cors});
 let response:Response;
 try{response=await handler()(req);}catch{response=Response.json({error:'Payout configuration unavailable'},{status:503});}
 const headers=new Headers(response.headers);for(const [k,v] of Object.entries(cors))headers.set(k,v);
 return new Response(response.body,{status:response.status,headers});
});
