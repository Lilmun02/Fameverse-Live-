import {useEffect,useRef} from 'react';
import {liveKeyboardOffset} from './live-keyboard.mjs';

export function useLiveKeyboard(){
  const stage=useRef(null);
  useEffect(()=>{
    const element=stage.current,viewport=window.visualViewport;
    if(!element||!viewport)return;
    let frame=0;
    const update=()=>{
      cancelAnimationFrame(frame);
      frame=requestAnimationFrame(()=>{
        const focused=document.activeElement;
        const editing=Boolean(focused?.matches('.fv-live-chat input')&&element.contains(focused));
        const offset=liveKeyboardOffset(element.getBoundingClientRect().bottom,viewport.offsetTop,viewport.height,editing);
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
