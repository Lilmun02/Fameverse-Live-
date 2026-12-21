import React from 'react';
import {createRoot} from 'react-dom/client';
import {ProfileMedia} from '../../src/recovered/ProfileMedia.jsx';
import CoinStore from '../../src/recovered/CoinStore.jsx';
import {NativeSettings} from '../../src/native-settings.jsx';
import '../../src/community.css';

const clip={owner_user_id:'fixture',id:'clip',media_type:'video',caption:'Fixture highlight',media_path:'fixture/clip.webm'};
const data={stories:async()=>[],highlights:{list:async()=>[clip],media:async()=>'/fixture-video.webm'}};
const route=new URLSearchParams(location.search);
const user={id:route.has('owner')?'fixture-owner':'fixture',email:'fixture@example.invalid'};
const scopedCoin={abortSignal:async()=>({data:{balance:55}})};
const client={
  auth:{getSession:async()=>({data:{session:{user,access_token:user.id}}})},
  from:()=>({select:()=>({eq:()=>({maybeSingle:()=>scopedCoin})})}),
  rpc:()=>({abortSignal:async()=>({data:[{withdrawable_cents:route.has('owner')?'0':2700,reserved_cents:route.has('owner')?'2500':0,pending_cents:0,paid_cents:0}]})}),
};
const settingsData={...data,profile:async()=>({id:user.id,name:'Fixture'})};
createRoot(document.getElementById('root')).render(
  route.has('settings')?<NativeSettings data={settingsData} client={client} user={user} onBack={()=>{}}/>:
  route.has('shop')?
  <CoinStore userId="fixture" onBack={()=>{window.fixtureBack=true}}/>:
  <main style={{transform:'translateZ(0)',height:100,overflow:'hidden'}}><ProfileMedia data={data} id="fixture"/></main>
);
