// Synthetic, local-only account and backend fixtures for the actual PWA entry point.
// Test doubles reject every non-approved request; no live service is contacted.
const people=[
  {id:'test-alpha',email:'alpha@example.invalid',username:'alpha',display_name:'Alpha Fixture',bio:'Alpha biography'},
  {id:'test-beta',email:'beta@example.invalid',username:'beta',display_name:'Beta Fixture',bio:'Beta biography'},
  {id:'test-creator',username:'creator',display_name:'Fixture Creator',follower_count:9}
];
let user=people[0],listeners=new Set();
const settings=new Map();
const writes=window.handoverFixtureWrites=[];
const session=()=>user?{user,access_token:'fixture-token-'+user.id}:null;
const account=()=>user?.id;
const balance=()=>account()==='test-alpha'?55:22;
const status=()=>account()==='test-alpha'?'accepted':'unsigned';
function result(value){return {data:value,error:null};}
function request(resolve){
  const filters=new Map();let singular=false,insert;
  const read=()=>Promise.resolve().then(()=>result(resolve({filters,singular,insert})));
  return {select(){return this;},eq(key,value){filters.set(key,value);return this;},in(key,values){filters.set(key,values);return this;},
    order(){return this;},range(){return this;},limit(){return this;},maybeSingle(){singular=true;return this;},single(){singular=true;return this;},
    upsert(value){insert=value;return this;},abortSignal(signal){if(signal?.aborted)return Promise.reject(Error('Aborted'));return read();},
    then(resolve,reject){return read().then(resolve,reject);}};
}
function table(name,{filters,singular,insert}){
  const id=account(); if(!id)throw Error('Signed out');
  const own=filters.get('user_id');
  if(name==='profiles'){const value=filters.get('id');return Array.isArray(value)?people.filter(p=>value.includes(p.id)):singular?people.find(p=>p.id===value)||null:people;}
  if(name==='follows'){
    const row={follower_id:'test-alpha',following_id:'test-creator'};
    const matched=[row].filter(r=>[...filters].every(([key,value])=>r[key]===value));
    return singular?matched[0]||null:matched;
  }
  if(name==='beta_coin_wallets'){if(own!==id)throw Error('Unscoped balance');return {user_id:id,balance:balance()};}
  if(name==='system_alert_preferences'){
    if(insert){if(insert.user_id!==id)throw Error('Wrong preference');settings.set(id,insert.opted_in);writes.push(['alerts',id,insert.opted_in]);}
    return {user_id:id,opted_in:settings.get(id)??false};
  }
  if(name==='creator_live_drafts'){if(own!==id)throw Error('Wrong draft account');return {user_id:id,title:'Fixture live title',goal:'',wishlist_gift_ids:[]};}
  if(['account_roles','creator_verification_requests'].includes(name))return null;
  if(['creator_profile_highlights','profile_recognition_awards','gift_events','beta_coin_ledger','creator_payout_requests'].includes(name))return [];
  throw Error('Unexpected fixture table: '+name);
}
function rpc(name,args){
  const id=account();if(!id)throw Error('Signed out');
  switch(name){
    case 'record_daily_open':return null;
    case 'get_profile_open_streak':return [{current_days:3,best_days:6}];
    case 'get_my_fameverse_policy_status':return [{user_id:id,policy_version:'2026-10',decision:status()}];
    case 'get_active_live_rooms_v2':return [{room_id:'fixture-room',host_user_id:'test-creator',host_display_name:'Fixture Creator',host_username:'creator',title:'Fixture room',fame_taps:9}];
    case 'get_recommended_creators_v2':return [people[2]];
    case 'list_active_creator_stories':return [];
    case 'get_fameverse_gift_catalog':return [];
    case 'get_my_coin_funding_breakdown':return [{total_balance:balance(),cash_backed_coins:0,promo_coins:balance()}];
    case 'get_creator_payout_summary':return [{withdrawable_cents:0,reserved_cents:0,pending_cents:0,paid_cents:0}];
    case 'get_creator_coin_exchange_history':return [];
    default:throw Error('Unexpected fixture RPC: '+name);
  }
}
export const auth={
  auth:{
    async getSession(){return {data:{session:session()}};},async getUser(){return {data:{user}};},
    onAuthStateChange(fn){listeners.add(fn);return {data:{subscription:{unsubscribe(){listeners.delete(fn);}}}};},
    async signInWithPassword({email}){user=people.find(p=>p.email===email)||null;for(const fn of listeners)fn('SIGNED_IN',session());return result(session());},
    async signOut(options){if(options.scope!=='local')throw Error('Fixture requires local sign-out');user=null;for(const fn of listeners)fn('SIGNED_OUT',null);return result(null);}
  },
  from:name=>request(context=>table(name,context)),
  rpc:(name,args)=>request(()=>rpc(name,args)),
  functions:{async invoke(name,{body}){if(name!=='stripe-checkout-session'||body.action!=='config')throw Error('Forbidden fixture transaction');return result({environment:'test',checkout_enabled:true,packs:[{id:'fixture-pack',coins:1000,price_cents:499,currency:'USD'}]});}}
};
