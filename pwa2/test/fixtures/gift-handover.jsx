import {legacySources} from '../../src/gift-pack.mjs';
import React from 'react';
import {giftPack,approvedPackUrl} from '../../src/gift-pack.mjs';
import {createRoot} from 'react-dom/client';
import {HostStage} from '../../src/host-live.jsx';
import {LiveVideo} from '../../src/viewer-live.jsx';
import '../../src/style.css';
import '../../src/community.css';

// Transaction-free PWA QA, with real renderer and synthetic room/catalog data.
const scenario=new URLSearchParams(location.search).get('view')||'viewer';
const hostId='7380401f-ee3a-4d06-a2e9-5248c56c9d6c',viewerId='f947360f-38dc-4aa4-a68d-099b72522941';
const profile={id:hostId,name:'Fixture Creator',username:'fixturecreator',avatar:'/icon.svg'};
const room={id:'fixture-room',host:profile};
const user={id:scenario==='host'?hostId:viewerId};
window.fixtureCohost=scenario==='cohost';
window.fixtureParticipants=[{userId:hostId,name:profile.name},{userId:'guest',name:'Fixture Guest'}];
window.fixtureSent=[];window.fixtureGiftCalls=[];window.fixtureGiftReceipts=[];window.fixtureReceiptReads=0;
let giftHandler;
window.fixtureEmitGift=payload=>giftHandler?.({payload});
const channel={
  on(type,filter,callback){if(type==='broadcast'&&filter.event==='gift')giftHandler=callback;return this;},
  subscribe(callback){callback('SUBSCRIBED');return this;},
  send:async event=>{window.fixtureSent.push(event);return 'ok';}
};
const originalFetch=window.fetch.bind(window);
window.fetch=(url,options)=>{
  if(url==='/api/live-gift'){window.fixtureGiftCalls.push(JSON.parse(options.body));throw Error('Network writes forbidden by gift handover QA');}
  return originalFetch(url,options);
};
const fixtureGifts=[
  {gift_id:'gift-first',label:'Amethyst Rose QA',cost_coins:5,cinematic:true,category:'fameverse',video_url:'https://fixture.invalid/first.webm'},
  {gift_id:'gift-second',label:'Second animation QA',cost_coins:10,cinematic:true,category:'fameverse',video_url:'https://fixture.invalid/second.webm'}
];
if(new URLSearchParams(location.search).has('legacyPack'))fixtureGifts.push(...Object.entries(legacySources).map(([id,url])=>({gift_id:id,label:id,cost_coins:100,cinematic:true,category:'fameverse',video_url:url})));
if(new URLSearchParams(location.search).has('registeredPack'))fixtureGifts.push(...giftPack.map((p,i)=>({gift_id:'fixture-registered-'+i,label:p.label,cost_coins:p.cost,category:'fameverse',cinematic:true,video_url:approvedPackUrl(p)})));
const fixtureQuery=value=>({select(){return this;},eq(){return this;},order(){return this;},limit(){return this;},maybeSingle(){return this;},abortSignal:async()=>({data:value})});
const client={channel:()=>channel,removeChannel:async()=>{},auth:{getSession:async()=>({data:{session:{user,access_token:'fixture'}}})},
  from:table=>{
    if(table==='gift_events'){window.fixtureReceiptReads++;return fixtureQuery(window.fixtureGiftReceipts);}
    return fixtureQuery(table==='beta_coin_wallets'?{balance:55}:table==='live_rooms'?{id:room.id,host_user_id:profile.id,status:'live'}:[]);
  },
  rpc:method=>{
    if(method==='get_my_coin_funding_breakdown')return fixtureQuery([{promo_coins:50}]);
    if(method==='get_fameverse_gift_catalog')return fixtureQuery(fixtureGifts);
    throw Error('Unexpected fixture RPC');
  }
};
const commentProfile=id=>({id,name:id==='guest'?'Fixture Guest':id===hostId?profile.name:'Fixture Viewer',gifterLevel:0});
const data={policy:async()=> 'accepted',profile:async id=>id===hostId?profile:commentProfile(id),
  liveCommentProfile:async id=>commentProfile(id),liveMiniProfile:async id=>({...commentProfile(id),username:'fixtureguest',avatar:'/icon.svg'}),
  liveTapTotal:async()=>137,recordLiveTaps:async()=>137,relationship:async()=>false};
const call={camera:{toggle:async()=>{},flip:async()=>{}},microphone:{toggle:async()=>{}}};
try{window.fixtureStream=await navigator.mediaDevices.getUserMedia({video:true,audio:false});}catch{window.fixtureStream=null;}
const stage=scenario==='host'?<HostStage room={room} call={call} data={data} client={client} user={user} ending={false} error="" onEnd={()=>{}}/>:
  <LiveVideo room={room} call={call} data={data} client={client} user={user} onExit={()=>{}}/>;
createRoot(document.getElementById('root')).render(stage);
