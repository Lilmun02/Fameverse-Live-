import {useEffect,useRef} from 'react';
import {liveKeyboardOffset} from './live-keyboard.mjs';

export function useLiveKeyboard(){
  const stage=useRef(null);
  useEffect(()=>{
    const element=stage.current,viewport=window.visualViewport;
    if(!element||!viewport)return;
    let frame=0,covered=0;
    const update=()=>{
      cancelAnimationFrame(frame);
      frame=requestAnimationFrame(()=>{
        const focused=document.activeElement;
        const editing=Boolean(focused?.matches('.fv-live-chat input,.fv-gift-quantity input')&&element.contains(focused));
        // Keep a measured keyboard offset until the visual viewport actually recovers.
        // Pointer/focus transfer can blur the composer or gift quantity before the keyboard closes.
        const offset=liveKeyboardOffset(element.getBoundingClientRect().bottom,viewport.offsetTop,viewport.height,editing||covered>0);
        covered=offset;
        element.style.setProperty('--fv-live-keyboard-offset',`${offset}px`);
      });
    };
    element.addEventListener('focusin',update);element.addEventListener('focusout',update);
    window.addEventListener('resize',update);viewport.addEventListener('resize',update);viewport.addEventListener('scroll',update);
    update();
    return ()=>{
      cancelAnimationFrame(frame);
      element.removeEventListener('focusin',update);element.removeEventListener('focusout',update);
      window.removeEventListener('resize',update);viewport.removeEventListener('resize',update);viewport.removeEventListener('scroll',update);
      element.style.removeProperty('--fv-live-keyboard-offset');
    };
  },[]);
  return stage;
}
