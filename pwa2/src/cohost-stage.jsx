import React from 'react';
import {ParticipantView} from '@stream-io/video-react-sdk';
import './cohost-stage.css';

function Square({participant,profile,transitioning,coins,label}){
  const avatar=profile?.avatar||participant?.image;
  return <div className="fv-cohost-square" aria-label={label}>
    {participant&&!transitioning?<ParticipantView participant={participant} trackType="videoTrack" ParticipantViewUI={null}/>:avatar?<img className="fv-cohost-avatar" src={avatar} alt=""/>:<span className="fv-cohost-fallback">{(profile?.name||label).slice(0,1).toUpperCase()}</span>}
    {Number.isSafeInteger(coins)&&coins>=0&&<span className="fv-cohost-coins" aria-label={label+' gifted coins'}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1 15 6 8 15 1 6Z" fill="#ad73ff"/></svg>{coins}</span>}
  </div>;
}
// The caller supplies only an authenticated, approved active co-host ID.
// Solo stage remains the existing full-canvas video; no placeholder boxes.
export function CohostStage({activeId,hostId,participants,hostProfile,guestProfile,hostTransitioning=false,guestTransitioning=false,hostCoins,guestCoins,children}){
  if(!activeId||activeId===hostId)return children;
  const host=participants.find(p=>p.userId===hostId),guest=participants.find(p=>p.userId===activeId);
  if(!host||!guest)return children;
  return <div className="fv-cohost-stage" aria-label="Co-host stage">
    <Square participant={host} profile={hostProfile} transitioning={hostTransitioning} coins={hostCoins} label="Host"/>
    <Square participant={guest} profile={guestProfile} transitioning={guestTransitioning} coins={guestCoins} label="Co-host"/>
  </div>;
}
