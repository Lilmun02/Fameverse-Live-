import {ownerTestAction} from './owner-one-dollar-test.mjs';
import {checkUSLivePayout,transferParameters} from './stripe-us-payout-contract.mjs';
import {createStripePayoutGateway,submitApprovedWithdrawal} from './stripe-us-payout-gateway.mjs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const json=(status,body)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const publicRequest=r=>r?{id:r.id,status:r.status,amount_cents:r.amount_cents,provider_status:r.provider_status,transfer_id:r.provider_batch_id,bank_payout_id:r.provider_item_id}:null;
const ready=a=>a?.country==='US'&&a.details_submitted===true&&a.payouts_enabled===true&&a.capabilities?.transfers==='active'&&['daily','weekly','monthly'].includes(a.settings?.payouts?.schedule?.interval);
export function createPayoutHandler({authenticate,rpc,stripe,returnUrl,getContactEmail=async()=>null,ownerTestEnabled=false}){
  return async req=>{
    if(req.method!=='POST')return json(405,{error:'Method not allowed'});
    try{
      const actor=await authenticate(req.headers.get('authorization')||'');
      if(!uuid.test(actor||''))return json(401,{error:'Sign in required'});
      const raw=await req.text();
      if(raw.length>1024)return json(400,{error:'Invalid request'});
      const input=JSON.parse(raw);
      const action=input?.action;
      if(['owner_test_status','owner_test_withdraw','owner_test_reconcile'].includes(action)){
        if(!ownerTestEnabled||actor!=='f947360f-38dc-4aa4-a68d-099b72522941')return json(action==='owner_test_status'?200:403,{enabled:false});
        const result=await ownerTestAction({actor,input,rpc,stripe});
        return json(result.enabled===false&&action!=='owner_test_status'?403:200,result);
      }
      const status=()=>rpc('fv_us_payout_status',{p_actor:actor});
      const p=await status();
      if(!p?.enabled)return action==='status'?json(200,{enabled:false}):json(403,{error:'Pilot not enabled'});
      if(action==='status'){
        const [account,balance]=await Promise.all([p.connected_account?stripe.account(p.connected_account):null,stripe.balance()]);
        const available=balance?.livemode===true?balance.available?.find(x=>x.currency==='usd')?.amount:null;
        return json(200,{enabled:true,bank_connected:Boolean(p.connected_account),bank_ready:ready(account),onboarding_claimed:p.onboarding_claimed===true,withdrawable_cents:p.withdrawable_cents,funds_ready:Number.isSafeInteger(available)&&available>=2500,request:publicRequest(p.request)});
      }
      if(action==='onboard'){
        if(input.confirm!==true)return json(400,{error:'Confirm bank setup'});
        let account=p.connected_account;
        if(!account){
          const email=await getContactEmail(req.headers.get('authorization')||'',actor);
          if(!await rpc('fv_us_payout_onboarding_claim',{p_actor:actor}))return json(409,{error:'Account creation needs review'});
          account=await stripe.createConnectedAccount(actor,email);
          await rpc('fv_us_payout_onboarding_save',{p_actor:actor,p_account:account});
        }
        return json(200,{url:await stripe.onboardingLink(account,returnUrl)});
      }
      if(action==='withdraw'){
        if(input.confirm!==true||input.amount_cents!==2500)return json(400,{error:'Confirm the real $25 withdrawal'});
        if(!p.connected_account||!p.request&&p.withdrawable_cents<2500)return json(409,{error:'Bank setup or cleared earnings required'});
        if(p.request&&p.request.status!=='approved')return json(409,{error:'Withdrawal already submitted; check status'});
        const [account,balance]=await Promise.all([stripe.account(p.connected_account),stripe.balance()]);
        // Validate funds before creating a new durable reservation.
        if(!ready(account)||balance?.livemode!==true||!(balance.available?.find(x=>x.currency==='usd')?.amount>=2500))return json(409,{error:'Bank verification or settled platform funds required'});
        const id=p.request?.id||await rpc('fv_us_payout_reserve',{p_actor:actor,p_amount:2500});
        const store={
          getApproved:async id=>{const current=await status();return current.request?.id===id?current.request:null;},
          claim:plan=>rpc('fv_us_payout_claim',{p_actor:actor,p_id:plan.id,p_amount:plan.amount,p_destination:plan.destination}),
          saveTransfer:(plan,receipt)=>rpc('fv_us_payout_transfer',{p_actor:actor,p_id:plan.id,p_transfer:receipt.transferId,p_payment:receipt.destinationPayment})
        };
        return json(200,await submitApprovedWithdrawal({requestId:id,store,stripe}));
      }
      if(action==='reconcile'){
        const r=p.request;
        if(!r||r.status!=='processing'||!r.provider_batch_id)return json(409,{error:'Verified transfer and bank payout reference required'});
        const plan={id:r.id,amount:r.amount_cents,currency:'usd',destination:r.payout_recipient};
        transferParameters(plan);
        const candidates=input.payout_id?[/^po_[A-Za-z0-9]+$/.test(input.payout_id)?input.payout_id:null].filter(Boolean):await stripe.recentAutomaticPayouts(plan.destination);
        for(const bank of candidates){
          const result=await stripe.reconcile(plan,r.provider_batch_id,bank);
          if(result==='paid'){await rpc('fv_us_payout_settle',{p_actor:actor,p_id:r.id,p_transfer:r.provider_batch_id,p_bank:bank});return json(200,{status:'paid'});}
          if(result==='reconciliation_required')return json(200,{status:result});
        }
        return json(200,{status:'processing'});
      }
      return json(400,{error:'Unknown action'});
    }catch{return json(409,{error:'Payout operation not confirmed. Check status before trying again.'});}
  };
}
// Supabase REST adapter: the service credential never reaches the client.
export function createLivePayoutEndpoint(env,fetchImpl=fetch){
  if(env.FV_US_PAYOUT_ENABLED!=='true')return ()=>json(503,{error:'USA payouts not enabled'});
  const url=new URL(env.SUPABASE_URL);
  if(url.protocol!=='https:'||!url.hostname.endsWith('.supabase.co')||url.pathname!=='/'||url.username||url.password)throw Error('Invalid backend URL');
  const service=env.SUPABASE_SERVICE_ROLE_KEY;
  const anon=env.SUPABASE_ANON_KEY;
  if(!service||!anon||env.STRIPE_ENVIRONMENT!=='live')throw Error('Live payout configuration required');
  const stripe=createStripePayoutGateway({secret:(env.STRIPE_LIVE_SECRET_KEY||'').trim(),fetchImpl});
  const returnUrl=env.FV_US_PAYOUT_RETURN_URL;
  const target=new URL(returnUrl);
  if(target.protocol!=='https:'||target.username||target.password)throw Error('Invalid onboarding return URL');
  async function api(path,token,key,body){
    const response=await fetchImpl(url.origin+path,{method:body?'POST':'GET',headers:{authorization:token,apikey:key,'content-type':'application/json'},body:body?JSON.stringify(body):undefined,redirect:'error',signal:AbortSignal.timeout(15000)});
    if(!response.ok)throw Error('Backend request not confirmed');
    const raw=await response.text();return raw?JSON.parse(raw):null;
  }
  return createPayoutHandler({stripe,returnUrl,ownerTestEnabled:env.FV_OWNER_TEST_ENABLED==='true',
    authenticate:async token=>{if(!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token))return null;try{return (await api('/auth/v1/user',token,anon)).id;}catch{return null;}},
    getContactEmail:async(token,actor)=>{const u=await api('/auth/v1/user',token,anon);if(u?.id!==actor||!u.email_confirmed_at||!u.email)throw Error('Verified contact email required');return u.email;},
    rpc:(name,args)=>api('/rest/v1/rpc/'+name,'Bearer '+service,service,args)
  });
}
