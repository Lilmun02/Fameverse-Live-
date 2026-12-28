import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {HostStage} from '../../src/host-live.jsx';
import {LiveVideo} from '../../src/viewer-live.jsx';
import {LiveSetup} from '../../src/live-setup.jsx';
import {useLiveFollow} from '../../src/live-interactions.jsx';
import '../../src/style.css';
import '../../src/community.css';

// All values below are synthetic visual-test inputs, never production data.
const scenario=new URLSearchParams(location.search).get('view')||'host';
const hostId=new URLSearchParams(location.search).has('ordinaryHost')?'ordinary-host':'7380401f-ee3a-4d06-a2e9-5248c56c9d6c',viewerId='f947360f-38dc-4aa4-a68d-099b72522941';
const profile={id:hostId,name:'Fixture Creator With An Exceptionally Long Display Name',username:'fixturecreator',avatar:'/icon.svg'};
const room={id:'fixture-room',host:profile};
const user={id:scenario==='host'?hostId:new URLSearchParams(location.search).has('ordinary')?'ordinary-viewer':viewerId};
window.fixtureCohost=scenario==='cohost';
window.fixtureCameraOff=new URLSearchParams(location.search).get('camera')==='off';
window.fixtureParticipants=[{userId:hostId,name:profile.name},...(new URLSearchParams(location.search).get('missing')==='guest'?[]:[{userId:'guest',name:'Fixture Guest'}])];
window.fixtureExited=0;
window.fixtureSent=[];window.fixtureFollowCalls=[];
const followedIds=new Set();
let commentHandler;
window.fixtureEmitComment=payload=>commentHandler?.({payload});
const channel={on(type,filter,callback){if(type==='broadcast'&&filter.event==='comment')commentHandler=callback;return this;},subscribe(callback){callback(new URLSearchParams(location.search).get('chat')==='connecting'?'CONNECTING':'SUBSCRIBED');return this;},send:async event=>{window.fixtureSent.push(event);if(event.event==='comment')await window.fixtureRelayComment?.(event.payload);return 'ok';}};
window.fixtureGiftCalls=[];
const originalFetch=window.fetch.bind(window);window.fetch=(url,options)=>{if(url==='/api/live-gift'){window.fixtureGiftCalls.push(JSON.parse(options.body));return Promise.resolve(Response.json([{wallet_balance:54,level:1}]));}return originalFetch(url,options);};
const fixtureGifts=[
  {gift_id:'rose',label:'Rose',cost_coins:1,category:'classic',symbol:'🌹',cinematic:false,...(new URLSearchParams(location.search).has('animatedRose')?{cinematic:true,video_url:'https://fixture.invalid/orbit.webm'}:{})},
  {gift_id:'fixture-orbit',label:'Orbit',cost_coins:5,category:'fameverse',cinematic:true,video_url:'https://fixture.invalid/orbit.webm'},
  {gift_id:'fixture-broken',label:'Broken',cost_coins:10,category:'fameverse',cinematic:true,video_url:'https://fixture.invalid/broken.webm'},
];
const fixtureQuery=value=>({select(){return this;},eq(){return this;},order(){return this;},limit(){return this;},maybeSingle(){return this;},abortSignal:async()=>({data:value})});
const supporterRows=new URLSearchParams(location.search).has('supporters')
  ?[25,12,8,3].map((coins,i)=>({id:'receipt-'+i,sender_user_id:'creator-'+i,recipient_user_id:hostId,gift_id:'fixture-orbit',quantity:1,coins_spent:coins}))
  :null;
const client={channel:()=>channel,removeChannel:async()=>{},auth:{getSession:async()=>({data:{session:{user,access_token:'fixture'}}})},
  from:table=>fixtureQuery(table==='beta_coin_wallets'?{balance:55}:table==='live_rooms'?{id:room.id,host_user_id:profile.id,status:'live'}:table==='gift_events'?supporterRows||[{id:'fixture-receipt',sender_user_id:'guest',recipient_user_id:hostId,gift_id:'rose',quantity:1,coins_spent:1}]:[]),
  rpc:(method,args)=>{if(method==='get_my_coin_funding_breakdown')return fixtureQuery([{promo_coins:50}]);if(method==='get_fameverse_gift_catalog')return fixtureQuery(fixtureGifts);if(method==='send_fameverse_gift'){window.fixtureGiftCalls.push(args);return fixtureQuery([{wallet_balance:54,level:1}]);}throw Error('Unexpected fixture RPC');}};
const commentProfile=id=>({id,name:id==='guest'?'Fixture Guest':id===hostId?profile.name:'Fixture Viewer',gifterLevel:id==='guest'?3:0});
window.fixtureRankCalls=[];
const data={rankings:async(category,period)=>{
    window.fixtureRankCalls.push([category,period]);
    return [{rank:1,name:'Fixture Leader',id:'winner',score:'14'}];
  },wishlistOptions:async()=>({gifts:[],selected:[]}),policy:async()=> 'accepted',profile:async id=>id===hostId?profile:{id,name:'Fixture Viewer'},
  liveCommentProfile:async id=>commentProfile(id),liveMiniProfile:async id=>({...commentProfile(id),username:'fixtureguest',avatar:'/icon.svg',bio:'Fixture bio',recognition:{verified:true,pioneer:true},canFollow:id!==user.id,following:followedIds.has(id),followsBack:new URLSearchParams(location.search).has('friends'),friends:followedIds.has(id)&&new URLSearchParams(location.search).has('friends')}),
  liveDraft:async()=>({title:'A fixture live title',goal:'Fixture goal'}),saveLiveDraft:async value=>value,
  liveTapTotal:async()=>window.fixtureReadTaps?window.fixtureReadTaps():137,recordLiveTaps:async(roomId,batch)=>window.fixtureWriteTaps?window.fixtureWriteTaps(roomId,batch):{total:137,classification:'eligible'},relationship:async id=>new URLSearchParams(location.search).has('lateRelation')?new Promise(resolve=>{window.fixtureReleaseRelation=()=>resolve(false);}):window.fixtureReadFollow?window.fixtureReadFollow(id):followedIds.has(id),toggleFollow:async(id,following)=>{window.fixtureFollowCalls.push({id,following});if(window.fixtureFailFollow)throw Error('Fixture follow failure');if(window.fixturePauseFollow)await new Promise(resolve=>{window.fixtureReleaseFollow=resolve;});if(window.fixtureWriteFollow)await window.fixtureWriteFollow(id,following);if(following)followedIds.add(id);else followedIds.delete(id);}};
window.fixtureFlipCalls=0;window.fixtureToggleCalls=[];window.fixtureDirectionCalls=[];
const call={camera:{state:{direction:'front'},selectDirection:async(...args)=>window.fixtureDirectionCalls.push(args),toggle:async()=>window.fixtureToggleCalls.push('camera'),flip:()=>{window.fixtureFlipCalls++;return new Promise(resolve=>{window.fixtureReleaseFlip=resolve;});}},microphone:{toggle:async()=>window.fixtureToggleCalls.push('microphone')}};
function FollowSwitchFixture(){
  const [hostId,setHostId]=useState('host');
  const follow=useLiveFollow(followData,{host:{id:hostId}},user);
  return <><button onClick={()=>setHostId('host-next')}>Switch fixture room</button>
    {follow.following!==null&&<button disabled={follow.busy} onClick={follow.toggle}>{follow.following?'Following':'Follow'}</button>}</>;
}
const followData={...data,toggleFollow:(id,following,signal)=>new Promise(resolve=>{
  window.fixturePendingFollow??=[];
  window.fixturePendingFollow.push({id,following,signal,resolve});
})};
if(!['setup','follow-switch'].includes(scenario))try{window.fixtureStream=await navigator.mediaDevices.getUserMedia({video:true,audio:false});}catch{window.fixtureStream=null;}
let stage;
if(scenario==='setup')stage=<div className="community-app"><main className="community-main"><LiveSetup data={data} user={{id:'host'}} onBroadcast={()=>{}}/></main></div>;
else if(scenario==='follow-switch')stage=<FollowSwitchFixture/>;
else if(scenario==='host')stage=<HostStage room={room} call={call} data={data} client={client} user={user} ending={false} error="" onEnd={()=>{window.fixtureExited++;}}/>;
else stage=<LiveVideo room={room} call={call} data={data} client={client} user={user} onExit={()=>{window.fixtureExited++;}}/>;
createRoot(document.getElementById('root')).render(stage);
