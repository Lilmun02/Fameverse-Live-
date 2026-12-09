import React from 'react';
import {createRoot} from 'react-dom/client';
import {HostStage} from '../../src/host-live.jsx';
import {LiveVideo} from '../../src/viewer-live.jsx';
import {LiveSetup} from '../../src/live-setup.jsx';
import {Home,Discover} from '../../src/community.jsx';
import '../../src/style.css';
import '../../src/community.css';

// All values below are synthetic visual-test inputs, never production data.
const scenario=new URLSearchParams(location.search).get('view')||'host';
const profile={id:'host',name:'Fixture Creator With An Exceptionally Long Display Name',username:'fixturecreator',avatar:'/icon.svg'};
const room={id:'fixture-room',host:profile};
const user={id:scenario==='host'?'host':'viewer'};
window.fixtureCohost=scenario==='cohost';
window.fixtureCameraOff=new URLSearchParams(location.search).get('camera')==='off';
window.fixtureParticipants=[{userId:'host',name:profile.name},...(new URLSearchParams(location.search).get('missing')==='guest'?[]:[{userId:'guest',name:'Fixture Guest'}])];
window.fixtureExited=0;
window.fixtureSent=[];window.fixtureFollowCalls=[];
let commentHandler;
window.fixtureEmitComment=payload=>commentHandler?.({payload});
const channel={on(type,filter,callback){if(type==='broadcast'&&filter.event==='comment')commentHandler=callback;return this;},subscribe(callback){callback(new URLSearchParams(location.search).get('chat')==='connecting'?'CONNECTING':'SUBSCRIBED');return this;},send:async event=>{window.fixtureSent.push(event);return 'ok';}};
const client={channel:()=>channel,removeChannel:async()=>{}};
const commentProfile=id=>({id,name:id==='guest'?'Fixture Guest':id==='host'?profile.name:'Fixture Viewer',gifterLevel:id==='guest'?3:0});
window.fixtureWatch=[];
const fixtureRooms=[{id:'followed-live',title:'Followed stream',host:{id:'followed',name:'Followed Creator',username:'followed'},taps:2},{id:'outside-live',title:'Outside stream',host:{id:'outside',name:'Outside Creator',username:'outside'},taps:1000}];
const data={rooms:async()=>fixtureRooms,discoverCreators:async()=>[],followingIds:async()=>new Set(['followed']),stories:async()=>[],policy:async()=> 'accepted',profile:async id=>id==='host'?profile:{id,name:'Fixture Viewer'},
  liveViewerActivity:async(roomId,ids)=>ids.map(id=>({id,name:'Verified '+id,taps:3})),liveCommentProfile:async id=>commentProfile(id),liveMiniProfile:async id=>({...commentProfile(id),username:'fixtureguest',avatar:'/icon.svg',canFollow:id!==user.id,following:false}),
  liveDraft:async()=>({title:'A fixture live title',goal:'Fixture goal'}),saveLiveDraft:async value=>value,
  liveTapTotal:async()=>137,recordLiveTaps:async()=>137,relationship:async()=>false,toggleFollow:async(id,following)=>{window.fixtureFollowCalls.push({id,following});}};
window.fixtureFlipCalls=0;
const call={camera:{toggle:async()=>{},flip:()=>{window.fixtureFlipCalls++;return new Promise(resolve=>{window.fixtureReleaseFlip=resolve;});}},microphone:{toggle:async()=>{}}};
if(scenario!=='setup'&&scenario!=='home'&&scenario!=='discover')try{window.fixtureStream=await navigator.mediaDevices.getUserMedia({video:true,audio:false});}catch{window.fixtureStream=null;}
let stage;
if(scenario==='discover')stage=<div className="community-app"><main className="community-main"><Discover data={data} userId="viewer" onOpen={()=>{}} onWatch={room=>window.fixtureWatch.push({id:room.id})} onProfile={()=>{}}/></main></div>;
else if(scenario==='home')stage=<div className="community-app"><main className="community-main"><Home data={data} userId="viewer" onOpen={()=>{}} onWatch={(room,lane)=>window.fixtureWatch.push({id:room.id,lane:lane.map(r=>r.id)})} onDiscover={()=>{}} onProfile={()=>{}}/></main></div>;
else if(scenario==='setup')stage=<div className="community-app"><main className="community-main"><LiveSetup data={data} user={{id:'host'}} onBroadcast={()=>{}}/></main></div>;
else if(scenario==='host')stage=<HostStage room={room} call={call} data={data} client={client} user={user} ending={false} error="" onEnd={()=>{window.fixtureExited++;}}/>;
else stage=<LiveVideo room={room} call={call} data={data} client={client} user={user} onExit={()=>{window.fixtureExited++;}}/>;
createRoot(document.getElementById('root')).render(stage);
