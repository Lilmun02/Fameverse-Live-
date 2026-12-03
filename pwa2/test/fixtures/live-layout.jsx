import React from 'react';
import {createRoot} from 'react-dom/client';
import {HostStage} from '../../src/host-live.jsx';
import {LiveVideo} from '../../src/viewer-live.jsx';
import {LiveSetup} from '../../src/live-setup.jsx';
import '../../src/style.css';
import '../../src/community.css';

// All values below are synthetic visual-test inputs, never production data.
const scenario=new URLSearchParams(location.search).get('view')||'host';
const profile={id:'host',name:'Fixture Creator With An Exceptionally Long Display Name',username:'fixturecreator',avatar:'/icon.svg'};
const room={id:'fixture-room',host:profile};
const user={id:scenario==='host'?'host':'viewer'};
window.fixtureCohost=scenario==='cohost';
window.fixtureCameraOff=new URLSearchParams(location.search).get('camera')==='off';
window.fixtureParticipants=[{userId:'host',name:profile.name},{userId:'guest',name:'Fixture Guest'}];
window.fixtureExited=0;
const channel={on(){return this;},subscribe(callback){callback('SUBSCRIBED');return this;},send:async()=> 'ok'};
const client={channel:()=>channel,removeChannel:async()=>{}};
const data={policy:async()=> 'accepted',profile:async id=>id==='host'?profile:{id,name:'Fixture Viewer'},
  liveDraft:async()=>({title:'A fixture live title',goal:'Fixture goal'}),saveLiveDraft:async value=>value,
  liveTapTotal:async()=>137,recordLiveTaps:async()=>137,relationship:async()=>false,toggleFollow:async()=>{}};
const call={camera:{toggle:async()=>{},flip:async()=>{}},microphone:{toggle:async()=>{}}};
if(scenario!=='setup')try{window.fixtureStream=await navigator.mediaDevices.getUserMedia({video:true,audio:false});}catch{window.fixtureStream=null;}
let stage;
if(scenario==='setup')stage=<div className="community-app"><main className="community-main"><LiveSetup data={data} user={{id:'host'}} onBroadcast={()=>{}}/></main></div>;
else if(scenario==='host')stage=<HostStage room={room} call={call} data={data} client={client} user={user} ending={false} error="" onEnd={()=>{window.fixtureExited++;}}/>;
else stage=<LiveVideo room={room} call={call} data={data} client={client} user={user} onExit={()=>{window.fixtureExited++;}}/>;
createRoot(document.getElementById('root')).render(stage);
