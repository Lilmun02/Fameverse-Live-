// Isolated request contract; NOT wired into the live endpoint.
// Stripe's recipient-only marketplace guide requires both collectors to be application.
// Current platform rejects that liability configuration. Do not activate without Stripe confirmation and owner approval.
export function buildRecipientAccount({actor,email,approvedResponsibilities}){
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(actor||""))throw Error("Invalid authenticated creator");
 if(typeof email!=="string"||email.length>254||!(/^[^\s@]+@[^\s@]+\.[^\s@]+$/).test(email))throw Error("Verified creator email required");
 if(approvedResponsibilities?.fees_collector!=="application"||approvedResponsibilities?.losses_collector!=="application")throw Error("Recipient-only marketplace responsibilities must be explicitly approved and supported by Stripe");
 return {path:"/v2/core/accounts",version:"2026-11-18.endive",idempotencyKey:"fv-us-owner-connect-v2-"+actor,body:{contact_email:email,identity:{country:"us"},dashboard:"express",defaults:{responsibilities:{fees_collector:"application",losses_collector:"application"}},configuration:{recipient:{capabilities:{stripe_balance:{stripe_transfers:{requested:true}}}}},metadata:{fameverse_creator_id:actor},include:["configuration.recipient","identity","requirements","defaults"]}};
}

export function buildRecipientOnboardingLink({account,returnUrl,refreshUrl}){
 if(!/^acct_[A-Za-z0-9]+$/.test(account||""))throw Error("Invalid connected account");
 const safeUrl=value=>{if(!["https://fameverse-pwa.vercel.app/","https://fameverse-pwa.vercel.app/?payout=retry"].includes(value))throw Error("Invalid Fameverse return URL");return value;};
 return {path:"/v2/core/account_links",version:"2026-11-18.endive",body:{account,use_case:{type:"account_onboarding",account_onboarding:{configurations:["recipient"],return_url:safeUrl(returnUrl),refresh_url:safeUrl(refreshUrl)}}}};
}
