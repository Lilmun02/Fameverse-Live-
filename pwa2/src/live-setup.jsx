import React,{useEffect,useRef,useState} from 'react';
import {createLocalCameraPreview} from './local-camera-preview.mjs';
import './live-setup.css';

export function LiveSetup({data,user,onBroadcast}){
  const [state,setState]=useState({loading:true});
  const [revision,setRevision]=useState(0);
  const [stream,setStream]=useState(null);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [confirm,setConfirm]=useState(false);
  const [draft,setDraft]=useState({title:'',goal:''});
  const [saved,setSaved]=useState({title:'',goal:''});
  const preview=useRef(null),video=useRef(null),saving=useRef(null);
  useEffect(()=>{
    const controller=new AbortController();
    setState({loading:true});
    data.policy(controller.signal).then(async policy=>{
      if(controller.signal.aborted)return;
      if(policy!=='accepted'){setState({restricted:true});return;}
      const [profile,fields]=await Promise.all([data.profile(user.id,controller.signal),data.liveDraft(controller.signal)]);
      if(controller.signal.aborted)return;
      if(profile?.id!==user.id)throw Error('Wrong profile');
      setDraft(fields);setSaved(fields);setState({profile});
    }).catch(()=>{if(!controller.signal.aborted)setState({error:true});});
    return ()=>controller.abort();
  },[data,user.id,revision]);
  useEffect(()=>{
    preview.current=createLocalCameraPreview({
      getMedia:constraints=>navigator.mediaDevices.getUserMedia(constraints),
      onStream:value=>{setStream(value);setBusy(false);},
      onError:()=>{setError('Camera preview could not start. Check your camera permission.');setBusy(false);}
    });
    return ()=>{preview.current?.dispose();saving.current?.abort();};
  },[]);
  useEffect(()=>{if(video.current)video.current.srcObject=stream;},[stream]);
  async function save(event){
    event.preventDefault();if(saving.current||busy)return;
    const controller=new AbortController();saving.current=controller;setBusy(true);setError('');
    try{const value=await data.saveLiveDraft(draft,controller.signal);if(!controller.signal.aborted){setDraft(value);setSaved(value);}}
    catch{if(!controller.signal.aborted)setError('Live draft could not be saved.');}
    finally{if(!controller.signal.aborted){saving.current=null;setBusy(false);}}
  }
  async function broadcast(){
    if(saving.current||busy||!draft.title.trim())return;
    const controller=new AbortController();saving.current=controller;setBusy(true);setError('');
    try{
      const value=await data.saveLiveDraft(draft,controller.signal);
      if(controller.signal.aborted)return;
      preview.current?.dispose();setStream(null);setConfirm(false);
      onBroadcast({draft:value,profile:state.profile});
    }catch{if(!controller.signal.aborted)setError('Could not prepare your live. Try again.');}
    finally{if(!controller.signal.aborted){saving.current=null;setBusy(false);}}
  }
  if(state.loading)return <p role="status">Loading…</p>;
  if(state.restricted)return <p className="community-message">Live hosting requires policy acceptance.</p>;
  if(state.error)return <div role="alert" className="community-message">Live setup could not load.<button onClick={()=>setRevision(n=>n+1)}>Retry</button></div>;
  return <section className="fv-live-setup">
    <header><div><small>LIVE</small><h1>Set up your live</h1><p>Give people a reason to join before the room opens.</p></div>{state.profile.avatar&&<img src={state.profile.avatar} alt=""/>}</header>
    <div className="fv-camera-preview">{stream?<video ref={video} muted autoPlay playsInline/>:<span>Camera preview is off</span>}</div>
    {!stream&&<button type="button" className="fv-preview-button" disabled={busy} onClick={()=>{setBusy(true);setError('');preview.current.start();}}>Preview camera</button>}
    <div className="fv-setup-identity">{state.profile.avatar&&<img src={state.profile.avatar} alt=""/>}<div><strong>{state.profile.name}</strong><small>@{state.profile.username}</small></div></div>
    <form onSubmit={save}>
      <label>Live title · Required<input value={draft.title} maxLength={80} onChange={e=>setDraft({...draft,title:e.target.value})} placeholder="What is this live about?"/></label>
      <label>Live goal · Optional<input value={draft.goal} maxLength={60} onChange={e=>setDraft({...draft,goal:e.target.value})} placeholder="Example: 1,000 likes or 20 gifts"/></label>
      <button type="submit" disabled={busy||(draft.title===saved.title&&draft.goal===saved.goal)}>Save draft</button>
    </form>
    <p className="muted">Camera and microphone permission is checked before your room opens. Confirm before starting your broadcast.</p>
    <button type="button" className="fv-go-live" disabled={busy||!draft.title.trim()} onClick={()=>setConfirm(true)}>Go Live</button>
    {confirm&&<div className="native-edit" role="alertdialog" aria-label="Start live broadcast"><p>Start your live broadcast?</p><button type="button" disabled={busy} onClick={broadcast}>{busy?'Starting…':'Confirm Go Live'}</button><button type="button" disabled={busy} onClick={()=>setConfirm(false)}>Cancel</button></div>}
    {error&&<p role="alert">{error}</p>}
  </section>;
}
