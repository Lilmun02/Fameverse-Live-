import React,{useEffect,useState} from 'react';
import './profile-media.css';
import {createPortal} from 'react-dom';
export function StoryViewer({story,onClose,onPrevious,onNext,actions,error}){
  const [failed,setFailed]=useState(false);
  useEffect(()=>setFailed(false),[story.id]);
  useEffect(()=>{
    const close=e=>{if(e.key==='Escape')onClose();};
    document.addEventListener('keydown',close);
    return()=>document.removeEventListener('keydown',close);
  },[onClose]);
  return createPortal(<div className="fv-restored-story" role="dialog" aria-modal="true" aria-label="Story">
    <header><strong>{story.name||'Highlight'}</strong><button aria-label="Close story" onClick={onClose}>×</button></header>
    <div className="fv-restored-story-media">
      {failed?<p role="alert">Story media unavailable.</p>:story.type==='video'?<video key={story.id} src={story.media} autoPlay playsInline controls onEnded={onNext} onError={()=>setFailed(true)}/>:<img src={story.media} alt={story.caption||'Story'} onError={()=>setFailed(true)}/>}
    </div>
    <footer>{story.caption&&<p>{story.caption}</p>}{error&&<p role="alert">{error}</p>}
      <nav>{onPrevious&&<button onClick={onPrevious}>Previous</button>}{actions}{onNext&&<button onClick={onNext}>Next</button>}</nav>
    </footer>
  </div>,document.body);
}
