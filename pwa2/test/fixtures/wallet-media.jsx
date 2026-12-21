import React from 'react';
import {createRoot} from 'react-dom/client';
import {ProfileMedia} from '../../src/recovered/ProfileMedia.jsx';
import CoinStore from '../../src/recovered/CoinStore.jsx';
import '../../src/community.css';

const clip={owner_user_id:'fixture',id:'clip',media_type:'video',caption:'Fixture highlight',media_path:'fixture/clip.webm'};
const data={stories:async()=>[],highlights:{list:async()=>[clip],media:async()=>'/fixture-video.webm'}};
createRoot(document.getElementById('root')).render(
  new URLSearchParams(location.search).has('shop')?
  <CoinStore userId="fixture" onBack={()=>{window.fixtureBack=true}}/>:
  <main style={{transform:'translateZ(0)',height:100,overflow:'hidden'}}><ProfileMedia data={data} id="fixture"/></main>
);
