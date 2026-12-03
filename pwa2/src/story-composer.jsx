import React,{useEffect,useRef,useState} from 'react';
import {validateStoryMedia} from './story-publish.mjs';

export function StoryComposer({data,onClose,onPublished}){
  const [file,setFile]=useState(null),[caption,setCaption]=useState(''),[url,setUrl]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const request=useRef(null);
  useEffect(()=>()=>request.current?.abort(),[]);
  useEffect(()=>{
    if(!file){setUrl('');return;}
    const next=URL.createObjectURL(file);setUrl(next);
    return ()=>URL.revokeObjectURL(next);
  },[file]);
  function select(event){
    const value=event.target.files?.[0];
    if(!value)return;
    try{validateStoryMedia(value,'');setFile(value);setError('');}
    catch(e){setError(e.message);setFile(null);event.target.value='';}
  }
  async function post(event){
    event.preventDefault();
    if(request.current||!file)return;
    const controller=new AbortController();request.current=controller;setBusy(true);setError('');
    try{await data.publishStory(file,caption,controller.signal);if(!controller.signal.aborted)onPublished();}
    catch{if(!controller.signal.aborted)setError('Story could not be confirmed. Check your Story Feed before retrying.');}
    finally{if(!controller.signal.aborted){request.current=null;setBusy(false);}}
  }
  return <section className="fv-story-view fv-story-composer" role="dialog" aria-modal="true" aria-label="Create story">
    <header><h2>Create Story</h2><button type="button" aria-label="Close story composer" onClick={onClose} disabled={busy}>×</button></header>
    <form onSubmit={post}>
      <label>Photo or video<input type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime" onChange={select} disabled={busy}/></label>
      {url&&(file.type.startsWith('video/')?<video src={url} controls playsInline/>:<img src={url} alt="Story preview"/>)}
      <label>Caption<input value={caption} onChange={e=>setCaption(e.target.value)} maxLength={160} disabled={busy} placeholder="Add a caption…"/></label>
      {error&&<p role="alert">{error}</p>}
      <button className="native-primary" type="submit" disabled={!file||busy}>{busy?'Posting…':'Post Story'}</button>
    </form>
  </section>;
}
