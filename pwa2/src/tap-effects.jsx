import React,{useEffect,useRef,useState} from 'react';
import './tap-effects.css';

// Decorative feedback only. Never modifies the authoritative tap total.
export function useTapEffects(roomId){
  const [effects,setEffects]=useState([]);
  const nextId=useRef(0);
  useEffect(()=>{setEffects([]);},[roomId]);
  function showEffect(event){
    const bounds=event.currentTarget.getBoundingClientRect();
    const x=event.detail?event.clientX-bounds.left:bounds.width/2;
    const y=event.detail?event.clientY-bounds.top:bounds.height/2;
    const id=++nextId.current;
    setEffects(previous=>[...previous.slice(-11),{id,x:Math.max(18,Math.min(bounds.width-18,x)),y:Math.max(24,Math.min(bounds.height-24,y))}]);
  }
  function removeEffect(id){setEffects(previous=>previous.filter(effect=>effect.id!==id));}
  return {effects,showEffect,removeEffect};
}
export function TapEffects({effects,removeEffect}){
  return <div className="fv-tap-effects" aria-hidden="true">
    {effects.map(effect=><span className="fv-tap-effect" key={effect.id} style={{left:effect.x,top:effect.y}} onAnimationEnd={()=>removeEffect(effect.id)}>
      <span data-tap-symbol="heart">♥</span><span data-tap-symbol="F">F</span>
    </span>)}
  </div>;
}
