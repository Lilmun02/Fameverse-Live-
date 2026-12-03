import React,{useEffect,useRef} from 'react';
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
    useCallSession:()=>({participants_count_by_role:{user:42}}),
    useCameraState:()=>({isMute:window.fixtureCameraOff,status:window.fixtureCameraOff?'disabled':'enabled',mediaStream:window.fixtureStream}),
    useMicrophoneState:()=>({isMute:false,status:'enabled'}),
    useParticipants:()=>window.fixtureParticipants,
  };
}
