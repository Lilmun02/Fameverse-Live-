import {validPayoutReturn} from './payout-origins.mjs';
export function managedAccountPayload(actor,email){
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(actor||""))throw Error("Invalid actor");
 if(typeof email!=="string"||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error("Verified contact email required");
 return {contact_email:email,identity:{country:"us"},dashboard:"express",defaults:{responsibilities:{fees_collector:"application",losses_collector:"stripe"}},configuration:{merchant:{capabilities:{card_payments:{requested:true}}},recipient:{capabilities:{stripe_balance:{stripe_transfers:{requested:true}}}}},metadata:{fameverse_creator_id:actor},include:["configuration.merchant","configuration.recipient","identity","defaults"]};
}
export function managedLinkPayload(account,url){
 if(!/^acct_[A-Za-z0-9]+$/.test(account||"")||!validPayoutReturn(url))throw Error("Invalid onboarding request");
 return {account,use_case:{type:"account_onboarding",account_onboarding:{return_url:url,refresh_url:url}}};
}
