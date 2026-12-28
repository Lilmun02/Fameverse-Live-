import React from 'react';
import {createRoot} from 'react-dom/client';
import {ProfileMedia} from '../../src/recovered/ProfileMedia.jsx';
import CoinStore from '../../src/recovered/CoinStore.jsx';
import {NativeSettings} from '../../src/native-settings.jsx';
import '../../src/community.css';

const clip={owner_user_id:'fixture',id:'clip',media_type:'video',caption:'Fixture highlight',media_path:'fixture/clip.webm'};
const data={stories:async()=>[],highlights:{list:async()=>[clip],media:async()=>'/fixture-video.webm'}};
const route=new URLSearchParams(location.search);
const user={id:route.has('owner')?'fixture-owner':route.has('unconfigured')?'7380401f-ee3a-4d06-a2e9-5248c56c9d6c':'fixture',email:'fixture@example.invalid'};
window.fixtureCoinBalance=55;
window.fixtureSignOutCalls=[];window.fixtureAlertWrites=[];
let alertRow=null;
const alerts={select(){return this;},eq(){return this;},maybeSingle(){return this;},single(){return this;},upsert(row){if(row.user_id!==user.id)throw Error('Wrong account');alertRow=row;window.fixtureAlertWrites.push(row.opted_in);return this;},abortSignal:async()=>({data:alertRow})};
const scopedCoin={abortSignal:async()=>({data:{user_id:route.has('wrong-balance')?'other':user.id,balance:route.has('string-balance')?String(window.fixtureCoinBalance):window.fixtureCoinBalance}})};
const historyRows={
  gift_events:[{id:'gift-1',sender_user_id:'other',recipient_user_id:user.id,gift_id:'rose',quantity:1,coins_spent:1,created_at:'2026-12-20'}],
  profiles:[{id:'other',display_name:'Fixture supporter'}],
  beta_coin_ledger:[{id:'coin-1',user_id:user.id,delta:10,event_type:'recharge',created_at:'2026-12-20'}],
  creator_payout_requests:[{id:'payout-1',creator_user_id:user.id,amount_cents:2500,status:'processing',requested_at:'2026-12-20'}],
};
const query=table=>({select(){return this;},eq(){return this;},order(){return this;},limit(){return this;},in(){return this;},maybeSingle(){return scopedCoin;},abortSignal:async()=>{if(table==='gift_events')window.fixtureGiftReads=(window.fixtureGiftReads||0)+1;return {data:historyRows[table]||[]};}});
const client={
  auth:{getSession:async()=>({data:{session:{user,access_token:user.id}}}),signOut:async options=>{window.fixtureSignOutCalls.push(options);return {error:null}}},
  from:table=>table==='system_alert_preferences'?alerts:query(table),
  rpc:()=>({abortSignal:async signal=>{
    if(route.has('pending-earnings')&&!window.fixtureEarningsReady)await new Promise(resolve=>signal.addEventListener('abort',resolve,{once:true}));
    return {data:[{withdrawable_cents:route.has('owner')?'0':2700,reserved_cents:route.has('owner')?'2500':0,pending_cents:0,paid_cents:0}]};
  }}),
};
const settingsData={...data,profile:async()=>({id:user.id,name:'Fixture'})};
createRoot(document.getElementById('root')).render(
  route.has('settings')?<NativeSettings data={settingsData} client={client} user={user} onBack={()=>{}}/>:
  route.has('shop')?
  <CoinStore userId="fixture" onBack={()=>{window.fixtureBack=true}}/>:
  <main style={{transform:'translateZ(0)',height:100,overflow:'hidden'}}><ProfileMedia data={data} id="fixture"/></main>
);
