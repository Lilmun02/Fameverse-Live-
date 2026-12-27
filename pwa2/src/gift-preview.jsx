import React,{useEffect,useRef,useState} from 'react';
import {unpackAlpha} from './gift-pack.mjs';
import {watchGiftPlayback} from './live-gift-playback.mjs';

// This local player has no wallet, send handler, room channel or receipt.
export function GiftPreview({gift,onClose}){
  const video=useRef(null),canvas=useRef(null);
  const [packed,setPacked]=useState(()=>!document.createElement('video').canPlayType('video/webm; codecs="vp9, opus"'));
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
      if(packed)setState('error');
      else {setState('loading');setPacked(true);}
    }
    function paint(){
      frame=undefined;
      if(stopped||failed||media.paused)return;
      if(media.readyState>=2){
        const w=packed?512:640,h=packed?288:360;
        if(screen.width!==w||screen.height!==h){screen.width=w;screen.height=h;}
        if(packed){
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
  return <section className="fv-pack-preview" role="dialog" aria-label={gift.label+' preview'}>
    <video ref={video} hidden playsInline onEnded={onClose}/>
    <canvas ref={canvas} aria-label={gift.label}/>
    {state==='loading'&&<span role="status">Loading gift…</span>}
    {state==='error'&&<span role="alert">Preview unavailable</span>}
    {state==='blocked'&&<button onClick={()=>video.current.play().catch(()=>setState('error'))}>Play with sound</button>}
    <button onClick={onClose}>Close preview</button>
  </section>;
}
