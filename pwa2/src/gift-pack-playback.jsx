import React,{useEffect,useRef,useState} from 'react';
import {unpackAlpha} from './gift-pack.mjs';
import {watchGiftPlayback} from './live-gift-playback.mjs';

// Receipt-only renderer. This component never calls a send endpoint.
export function GiftPackPlayback({gift,onComplete}){
  const video=useRef(null),canvas=useRef(null),complete=useRef(onComplete);
  complete.current=onComplete;
  const [packed,setPacked]=useState(()=>gift.portrait||!document.createElement('video').canPlayType('video/webm; codecs="vp9, opus"'));
  const [state,setState]=useState('loading');
  useEffect(()=>{
    const media=video.current,screen=canvas.current;
    const ctx=screen.getContext('2d');
    let stopped=false,failed=false,frame,stopWatch=()=>{};
    function clearFrame(){
      if(frame===undefined)return;
      if(media.cancelVideoFrameCallback)media.cancelVideoFrameCallback(frame);
      else cancelAnimationFrame(frame);
      frame=undefined;
    }
    function fail(){
      if(stopped||failed)return;
      failed=true;stopWatch();clearFrame();media.pause();
      ctx.clearRect(0,0,screen.width,screen.height);
      if(packed)complete.current();
      else {setState('loading');setPacked(true);}
    }
    function paint(){
      frame=undefined;
      if(stopped||failed||media.paused)return;
      if(media.readyState>=2){
        const w=packed?media.videoWidth/2:media.videoWidth,h=media.videoHeight;
        if(!Number.isInteger(w)||w<1||h<1||w>1280||h>1280){fail();return;}
        if(screen.width!==w||screen.height!==h){screen.width=w;screen.height=h;}
        if(packed){
          if(scratch.width!==w*2||scratch.height!==h){scratch.width=w*2;scratch.height=h;}
          buffer.drawImage(media,0,0);
          const image=buffer.getImageData(0,0,w*2,h);
          unpackAlpha(image.data,w,h);
          ctx.putImageData(image,0,0);
        }else{
          ctx.clearRect(0,0,w,h);
          ctx.drawImage(media,0,0,w,h);
          if(!checked){
            checked=true;
            if(ctx.getImageData(0,0,1,1).data[3]===255){ctx.clearRect(0,0,w,h);fail();return;}
          }
        }
        setState('playing');
      }
      if(media.requestVideoFrameCallback)frame=media.requestVideoFrameCallback(paint);
      else frame=requestAnimationFrame(paint);
    }
    let checked=false;
    const scratch=document.createElement('canvas');
    scratch.width=1024;scratch.height=288;
    const buffer=scratch.getContext('2d',{willReadFrequently:true});
    media.onplaying=()=>{
      if(stopped||failed)return;
      stopWatch();stopWatch=watchGiftPlayback(media,fail);
      if(frame===undefined)paint();
    };
    media.onerror=fail;
    media.src=packed?gift.fallback:gift.video;
    stopWatch=watchGiftPlayback(media,fail);
    media.play().catch(error=>{
      if(stopped||failed)return;
      if(error.name==='NotAllowedError'){stopWatch();setState('blocked');}
      else fail();
    });
    return ()=>{
      stopped=true;
      media.onplaying=media.onerror=null;
      stopWatch();clearFrame();
      media.pause();media.removeAttribute('src');media.load();
    };
  },[gift,packed]);
  return <div className="fv-pack-playback">
    <video ref={video} hidden playsInline onEnded={()=>complete.current()}/>
    <canvas ref={canvas} aria-label={gift.label}/>
    {state==='blocked'&&<button type="button" className="fv-play-gift" onClick={()=>video.current.play().catch(()=>setState('blocked'))}>Play gift with sound</button>}
  </div>;
}
