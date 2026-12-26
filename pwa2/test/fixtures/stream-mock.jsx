import React,{useEffect,useRef,useState} from 'react';
// Local fixture only. No Stream calls are made.
export class StreamVideoClient {}
export function StreamVideo({children}){return children;}
export function StreamCall({children}){return children;}
export function ParticipantView(){
  const video=useRef(null);
  useEffect(()=>{if(video.current)video.current.srcObject=window.fixtureStream;},[]);
  return <div className="str-video__participant-view"><video ref={video} className="str-video__video str-video__video--tall" autoPlay playsInline muted/></div>;
}
export function useCallStateHooks(){
  return {
    useCallSession:()=>{
      const [ended,setEnded]=useState(false);
      useEffect(()=>{const end=()=>setEnded(true);window.addEventListener('fixture-live-ended',end);return()=>window.removeEventListener('fixture-live-ended',end);},[]);
      return {participants_count_by_role:{user:42},...(ended?{live_ended_at:'2026-12-26T00:00:00Z'}:{})};
    },
    useCameraState:()=>({isMute:window.fixtureCameraOff,status:window.fixtureCameraOff?'disabled':'enabled',mediaStream:window.fixtureStream}),
    useMicrophoneState:()=>({isMute:false,status:'enabled'}),
    useParticipants:()=>window.fixtureParticipants,
  };
}
