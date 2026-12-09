import React,{useRef,useState} from 'react';

// Visual feedback only, bounded independently from server-authoritative taps.
export function useTapEffects(){
  const nextId=useRef(0);
  const [items,setItems]=useState([]);
  function emit(){
    const id=++nextId.current;
    setItems(previous=>[...previous.slice(-11),id]);
  }
  function remove(id){setItems(previous=>previous.filter(value=>value!==id));}
  return {items,emit,remove};
}
export function TapEffects({effects}){
  return <div className="fv-tap-effects" aria-hidden="true">
    {effects.items.map(id=><span className="fv-tap-effect" key={id} style={{'--tap-lane':String(id%4)}} onAnimationEnd={()=>effects.remove(id)}><span className="fv-tap-heart">♥</span><span className="fv-tap-f">F</span></span>)}
  </div>;
}
