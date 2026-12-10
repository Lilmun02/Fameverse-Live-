// Isolated owner treasury test only. Never call from a public withdrawal endpoint.
// All pilot fields must come from a durable service-only reservation, not client input.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function ownerTestTransfer({actor,confirmed,pilot,account,balance}){
 if(!uuid.test(actor||'')||confirmed!==true||pilot?.actor!==actor||pilot.owner_role_verified!==true||pilot.enabled!==true||pilot.phase!=='reserved'||!uuid.test(pilot.id||'')||pilot.amount_cents!==100||pilot.funding_source!=='owner_treasury_test')throw Error('One-time owner test reservation required');
 if(!/^acct_[A-Za-z0-9]+$/.test(account?.id||'')||account.id!==pilot.destination||account.country!=='US'||account.details_submitted!==true||account.payouts_enabled!==true||account.capabilities?.transfers!=='active')throw Error('Verified owner bank account required');
 if(!['daily','weekly','monthly'].includes(account.settings?.payouts?.schedule?.interval))throw Error('Automatic bank payout schedule required');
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

export function ownerTestBankState(pilot,transfer,payout,rows,account){
 const receipt=verifyOwnerTestReceipt(pilot,transfer);
 if(receipt.transferId!==pilot.transfer_id||receipt.destinationPayment!==pilot.destination_payment||account!==pilot.destination)throw Error('Receipt mismatch');
 if(!/^po_[A-Za-z0-9]+$/.test(payout?.id||'')||payout.livemode!==true||payout.automatic!==true||payout.currency!=='usd'||!Array.isArray(rows))return 'processing';
 if(rows.filter(r=>r.source===receipt.destinationPayment&&r.currency==='usd'&&r.amount===100).length!==1)return 'processing';
 return payout.status==='paid'?'paid':['failed','canceled'].includes(payout.status)?'reconciliation_required':'processing';
}
export async function ownerTestAction({actor,input,rpc,stripe}){
 const status=()=>rpc('fv_owner_test_status',{p_actor:actor});
 const p=await status();
 if(!uuid.test(actor||'')||p?.enabled!==true||p.actor!==actor||p.owner_role_verified!==true||!uuid.test(p.id||'')||p.amount_cents!==100||p.funding_source!=='owner_treasury_test'||!/^acct_[A-Za-z0-9]+$/.test(p.destination||''))return {enabled:false};
 if(input.action==='owner_test_status'){
   const [account,balance]=await Promise.all([stripe.account(p.destination),stripe.balance()]);
   const funds=balance?.available?.find(x=>x.currency==='usd')?.amount;
   const bankReady=account?.id===p.destination&&account.country==='US'&&account.details_submitted===true&&account.payouts_enabled===true&&account.capabilities?.transfers==='active'&&['daily','weekly','monthly'].includes(account.settings?.payouts?.schedule?.interval);
   return {enabled:true,phase:p.phase,amount_cents:100,bank_ready:bankReady,funds_ready:balance?.livemode===true&&Number.isSafeInteger(funds)&&funds>=100};
 }
 if(input.action==='owner_test_withdraw'){
   if(input.confirm!==true||input.amount_cents!==100)throw Error('Confirm exactly one dollar');
   return submitOwnerTest({actor,confirmed:true,stripe,store:{
     status:async()=>status(),
     claim:(a,i)=>rpc('fv_owner_test_claim',{p_actor:a,p_id:i}),
     save:(a,i,r)=>rpc('fv_owner_test_transfer',{p_actor:a,p_id:i,p_transfer:r.transferId,p_payment:r.destinationPayment})
   }});
 }
 if(input.action==='owner_test_reconcile'){
   if(p.phase==='bank_paid')return {status:'paid'};
   if(p.phase!=='transferred')return {status:'processing',stage:'reconciliation_required'};
   const candidates=await stripe.recentAutomaticPayouts(p.destination);
   for(const id of candidates){
     const state=await stripe.reconcileOwnerTest(p,id);
     if(state==='paid'){
       if(!await rpc('fv_owner_test_settle',{p_actor:actor,p_id:p.id,p_transfer:p.transfer_id,p_bank:id}))throw Error('Settlement not saved');
       return {status:'paid'};
     }
     if(state==='reconciliation_required')return {status:'processing',stage:state};
   }
   return {status:'processing'};
 }
 throw Error('Unknown owner test action');
}
