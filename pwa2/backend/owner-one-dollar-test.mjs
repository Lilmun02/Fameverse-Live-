// Isolated owner treasury test only. Never call from a public withdrawal endpoint.
// All pilot fields must come from a durable service-only reservation, not client input.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function ownerTestTransfer({actor,confirmed,pilot,account,balance}){
 if(!uuid.test(actor||'')||confirmed!==true||pilot?.actor!==actor||pilot.owner_role_verified!==true||pilot.enabled!==true||pilot.phase!=='reserved'||!uuid.test(pilot.id||'')||pilot.amount_cents!==100||pilot.funding_source!=='owner_treasury_test')throw Error('One-time owner test reservation required');
 if(!/^acct_[A-Za-z0-9]+$/.test(account?.id||'')||account.id!==pilot.destination||account.country!=='US'||account.details_submitted!==true||account.payouts_enabled!==true||account.capabilities?.transfers!=='active')throw Error('Verified owner bank account required');
 const funds=balance?.available?.find(x=>x.currency==='usd')?.amount;
 if(balance?.livemode!==true||!Number.isSafeInteger(funds)||funds<100)throw Error('Settled platform funds required');
 return {path:'/v1/transfers',idempotencyKey:'fv-owner-treasury-test-'+pilot.id,body:{amount:'100',currency:'usd',destination:account.id,'metadata[fameverse_owner_test_id]':pilot.id,'metadata[funding_source]':'owner_treasury_test'}};
}
