import React,{useEffect,useRef,useState} from 'react';
import './live-setup.css';

export function LiveSetup({data,user,onBroadcast}){
  const [state,setState]=useState({loading:true});
  const [revision,setRevision]=useState(0);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [confirm,setConfirm]=useState(false);
  const [draft,setDraft]=useState({title:'',goal:''});
  const [saved,setSaved]=useState({title:'',goal:''});
  const [choices,setChoices]=useState(null);
  const [picking,setPicking]=useState(false);
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    if(!state.profile)return;
    const controller=new AbortController();
    setChoices(null);
    data.wishlistOptions(controller.signal).then(value=>{
      if(!controller.signal.aborted)setChoices(value);
    },()=>{if(!controller.signal.aborted)setChoices({error:true});});
    return ()=>controller.abort();
  },[data,state.profile,retry]);
  const saving=useRef(null);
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
  useEffect(()=>()=>saving.current?.abort(),[]);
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
      if(await data.policy(controller.signal)!=='accepted'){
        if(!controller.signal.aborted){setConfirm(false);setState({restricted:true});}
        return;
      }
      if(controller.signal.aborted)return;
      const value=await data.saveLiveDraft(draft,controller.signal);
      if(controller.signal.aborted)return;
      setConfirm(false);
      onBroadcast({draft:{...value,wishlist:choices?.selected||[]},profile:state.profile});
    }catch{if(!controller.signal.aborted)setError('Could not prepare your live. Try again.');}
    finally{if(!controller.signal.aborted){saving.current=null;setBusy(false);}}
  }
  if(state.loading)return <p role="status">Loading…</p>;
  if(state.restricted)return <p className="community-message">Live hosting requires policy acceptance.</p>;
  if(state.error)return <div role="alert" className="community-message">Live setup could not load.<button onClick={()=>setRevision(n=>n+1)}>Retry</button></div>;
  return <section className="fv-live-setup">
    <header><h1>Set up your live</h1></header>
    {picking&&choices?.gifts?<div className="setup-picker">
      <strong>Wishlist gifts · {choices.selected.length}/10</strong>
      <div className="setup-grid">{choices.gifts.map(g=>{
        const active=choices.selected.includes(g.id);
        return <button type="button" key={g.id} aria-pressed={active} disabled={!active&&choices.selected.length>=10}
          onClick={()=>setChoices({...choices,selected:active?choices.selected.filter(id=>id!==g.id):[...choices.selected,g.id]})}>
          {g.label}<small>{g.cost.toLocaleString()} coins</small></button>;
      })}</div>
      <button type="button" onClick={()=>setPicking(false)}>Done</button>
    </div>:<>
    <div className="fv-setup-identity">{state.profile.avatar&&<img src={state.profile.avatar} alt=""/>}<div><strong>{state.profile.name}</strong><small>@{state.profile.username}</small></div></div>
    <form onSubmit={save}>
      <label>Live title · Required<input value={draft.title} maxLength={80} onChange={e=>setDraft({...draft,title:e.target.value})} placeholder="What is this live about?"/></label>
      <label>Live goal · Optional<input value={draft.goal} maxLength={60} onChange={e=>setDraft({...draft,goal:e.target.value})} placeholder="Example: 1,000 likes or 20 gifts"/></label>
      <button type="submit" disabled={busy||(draft.title===saved.title&&draft.goal===saved.goal)}>Save draft</button>
    </form>
    {!choices?<p role="status">Loading wishlist…</p>:choices.error?
      <button type="button" onClick={()=>setRetry(n=>n+1)}>Wishlist unavailable · Retry</button>:
      <button type="button" disabled={busy||!choices.gifts.length} onClick={()=>setPicking(true)}>Wishlist gifts · {choices.selected.length} selected</button>}
    <p className="muted">Wishlist changes apply to this live only. Camera and microphone start after confirmation.</p>
    <button type="button" className="fv-go-live" disabled={busy||!choices||!draft.title.trim()} onClick={()=>setConfirm(true)}>Go Live</button>
    {confirm&&<div className="native-edit" role="alertdialog" aria-label="Start live broadcast"><p>Start your live broadcast{choices?.error?' without a wishlist':''}?</p><button type="button" disabled={busy} onClick={broadcast}>{busy?'Starting…':'Confirm Go Live'}</button><button type="button" disabled={busy} onClick={()=>setConfirm(false)}>Cancel</button></div>}
    {error&&<p role="alert">{error}</p>}
    </>}
  </section>;
}
