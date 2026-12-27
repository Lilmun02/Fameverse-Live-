import React from 'react';
const host={id:'fixture',name:'Fixture Host',username:'fixturehost',avatar:''};
export const user=host;
const events=window.fixtureEndEvents=[];
const tracks=window.fixtureEndTracks=[];
let media={};
let roomId;
const data={stories:async()=>[],rooms:async()=>window.fixtureRooms||[],discoverCreators:async()=>[],followingIds:async()=>{
    if(window.fixtureSocialOffline)throw Error('Social data offline');
    return new Set();
  },policy:async()=> 'accepted',
  profile:async id=>id===host.id?host:{id,name:'Fixture Gifter'},liveDraft:async()=>({title:'Verified fixture session',goal:''}),saveLiveDraft:async draft=>draft,
  wishlistOptions:async()=>({gifts:[],selected:[]}),liveTapTotal:async()=>0};
export const createCommunityData=()=>data;
const query=value=>({select(){return this;},eq(){return this;},gte(){return this;},lt(){return this;},order(){return this;},limit(){return this;},single(){return this;},maybeSingle(){return this;},abortSignal:async()=>({data:typeof value==='function'?value():value})});
export const client={
  auth:{getSession:async()=>({data:{session:{user,access_token:'fixture-token'}}})},
  from(table){
    if(table==='live_rooms')return {select:()=>query([]),update(row){return query(()=>{if(row.status==='ended'&&roomId){events.push('room-end');roomId=null;}return [];});},insert(row){roomId=row.id;events.push('room-start');return query({id:row.id,host_user_id:row.host_user_id,title:row.title,goal:row.goal});}};
    if(table==='gift_events')return query([{id:'receipt',sender_user_id:'gifter',gift_id:'rose',quantity:2,coins_spent:2}]);
    throw Error('Unexpected fixture table '+table);
  },
  rpc(name){if(name==='get_fameverse_gift_catalog')return query([{gift_id:'rose',label:'Rose',cost_coins:1,symbol:'🌹'}]);throw Error('Unexpected fixture RPC '+name);},
  channel:()=>({on(){return this;},subscribe(fn){fn('SUBSCRIBED');return this;}}),removeChannel:async()=>{}
};
const originalFetch=window.fetch.bind(window);
window.fetch=(input,init)=>{
  if(input==='/api/stream-token'){const body=JSON.parse(init.body);return Promise.resolve(Response.json({user_id:user.id,call_id:'fv_'+body.room_id,role:'host',api_key:'fixture',user_token:'fixture'}));}
  return originalFetch(input,init);
};
function device(kind){
  const state={};
  return {state,async enable(){
    media[kind]=await navigator.mediaDevices.getUserMedia({audio:kind==='audio',video:kind==='video'});state.mediaStream=media[kind];state.status='enabled';tracks.push(...media[kind].getTracks());events.push(kind+'-on');
  },async disable(){media[kind]?.getTracks().forEach(track=>track.stop());state.status='disabled';events.push(kind+'-off');}};
}
const call={camera:device('video'),microphone:device('audio'),getOrCreate:async()=>{for(const device of [call.camera,call.microphone])if(device.state.status===undefined)await device.enable().catch(()=>{});},join:async()=>events.push('join'),goLive:async()=>{const video=document.querySelector('.fv-live-canvas video');window.fixturePreviewAtBroadcast=Boolean(video?.readyState>=2&&video.videoWidth>0&&video.srcObject===media.video);events.push('broadcast');return {call:{session:{id:'fixture-session',live_started_at:'2026-12-23T00:00:00Z'}}};},stopLive:async()=>{events.push('stop-live');return {call:{session:{id:'fixture-session',live_started_at:'2026-12-23T00:00:00Z',live_ended_at:'2026-12-23T00:01:03Z'}}};},leave:async()=>events.push('leave')};
export class StreamVideoClient {call(){return call;} async disconnectUser(){events.push('disconnect');}}
export function StreamVideo({children}){return children;}
export function StreamCall({children}){return children;}
export function ParticipantView(){return null;}
export function useCallStateHooks(){return {useCallSession:()=>({participants_count_by_role:{user:3}}),useCameraState:()=>({isMute:false,mediaStream:media.video}),useMicrophoneState:()=>({isMute:false}),useParticipants:()=>[{userId:host.id,name:host.name}]};}
