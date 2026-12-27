import React,{useEffect,useRef,useState} from 'react';
import {unpackAlpha} from './gift-pack.mjs';

// This local player has no wallet, send handler, room channel or receipt.
export function GiftPreview({gift,onClose}){
  const video=useRef(null),canvas=useRef(null);
  const [packed,setPacked]=useState(()=>!document.createElement('video').canPlayType('video/webm; codecs="vp9, opus"'));
  const [state,setState]=useState('loading');
  useEffect(()=>{
    const media=video.current,screen=canvas.current;
    const ctx=screen.getContext('2d');
    let stopped=false,frame;
    function fail(){
      if(stopped)return;
      media.pause();
      if(packed)setState('error');
      else {setState('loading');setPacked(true);}
    }
    function paint(){
      if(stopped||media.paused)return;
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
    media.onplaying=()=>{if(frame===undefined)paint();};
    media.onerror=fail;
    media.src=packed?gift.fallback:gift.video;
    media.play().catch(error=>{
      if(stopped)return;
      if(error.name==='NotAllowedError')setState('blocked');
      else fail();
    });
    return ()=>{
      stopped=true;
      media.onplaying=media.onerror=null;
      if(frame!==undefined&&media.cancelVideoFrameCallback)media.cancelVideoFrameCallback(frame);
      else cancelAnimationFrame(frame);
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
