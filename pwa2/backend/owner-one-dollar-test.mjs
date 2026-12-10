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

export function verifyOwnerTestReceipt(pilot,transfer){
 if(!/^tr_[A-Za-z0-9]+$/.test(transfer?.id||'')||transfer.livemode!==true||transfer.amount!==100||transfer.currency!=='usd'||transfer.destination!==pilot.destination||transfer.reversed!==false||transfer.amount_reversed!==0||transfer.metadata?.fameverse_owner_test_id!==pilot.id||transfer.metadata?.funding_source!=='owner_treasury_test'||!/^(py|ch)_[A-Za-z0-9]+$/.test(transfer.destination_payment||''))throw Error('Unverified test transfer');
 return {transferId:transfer.id,destinationPayment:transfer.destination_payment};
}
export async function submitOwnerTest({actor,confirmed,store,stripe}){
 const pilot=await store.status(actor);
 if(pilot?.phase!=='ready'||pilot.actor!==actor||confirmed!==true)throw Error('Test unavailable or already claimed');
 const [account,balance]=await Promise.all([stripe.account(pilot.destination),stripe.balance()]);
 // Check readiness before the one-time claim, then never blindly retry.
 ownerTestTransfer({actor,confirmed,pilot:{...pilot,phase:'reserved'},account,balance});
 if(!await store.claim(actor,pilot.id))throw Error('Test already claimed');
 try{
   const reserved=await store.status(actor);
   if(reserved.id!==pilot.id||reserved.destination!==pilot.destination)throw Error('Reservation changed');
   const request=ownerTestTransfer({actor,confirmed,pilot:reserved,account,balance});
   const receipt=verifyOwnerTestReceipt(reserved,await stripe.submitOwnerTest(request));
   if(!await store.save(actor,pilot.id,receipt))throw Error('Receipt not saved');
   return {status:'processing',stage:'automatic_bank_payout_pending'};
 }catch{return {status:'processing',stage:'reconciliation_required'};}
}
