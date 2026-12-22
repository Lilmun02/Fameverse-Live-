import React,{useEffect,useState,useRef} from 'react';
import {StoryComposer} from '../story-composer.jsx';
import {StoryViewer} from './StoryViewer.jsx';


function MediaThumbnail({source,type}){
  const [failed,setFailed]=useState(false);
  useEffect(()=>setFailed(false),[source]);
  if(!source||failed)return <span aria-hidden="true">{type==='video'?'▶':'✦'}</span>;
  return type==='video'?<video className="fv-media-thumb" src={source+'#t=0.1'} muted playsInline preload="metadata" onError={()=>setFailed(true)} aria-hidden="true"/>:<img src={source} alt="" loading="lazy" onError={()=>setFailed(true)}/>;
}
function HighlightThumbnail({data,item}){
  const [url,setUrl]=useState(null);
  useEffect(()=>{
    const c=new AbortController();setUrl(null);
    data.highlights.media(item,c.signal).then(value=>{if(!c.signal.aborted)setUrl(value);},()=>{});
    return()=>c.abort();
  },[data,item]);
  return <MediaThumbnail source={url} type={item.media_type}/>;
}

export function ProfileMedia({data,id,own,accepted,tiles=false}){
  const [panel,setPanel]=useState(null);
  const [state,setState]=useState({}),[rev,refresh]=useState(0),[view,setView]=useState(null),[composer,setComposer]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const action=useRef(false);
  useEffect(()=>{
    const c=new AbortController();
    setState({});
    Promise.allSettled([data.stories(c.signal),data.highlights.list(id,c.signal)]).then(([s,h])=>{
      if(!c.signal.aborted)setState({stories:s.status==='fulfilled'?s.value.filter(r=>r.owner===id):null,highlights:h.status==='fulfilled'?h.value:null});
    });
    return()=>c.abort();
  },[data,id,rev]);
  async function openHighlight(item){
    setError('');setBusy(true);
    try{const media=await data.highlights.media(item,new AbortController().signal);setView({id:item.id,media,type:item.media_type,caption:item.caption,highlight:item});}
    catch{setError('Highlight could not load.');}finally{setBusy(false);}
  }
  async function save(story){
    if(action.current)return;
    action.current=true;setBusy(true);setError('');
    try{await data.highlights.save(story);setView(null);refresh(n=>n+1);}
    catch{setError('Highlight could not be confirmed. Refresh before retrying.');}finally{action.current=false;setBusy(false);}
  }
  async function remove(item){
    if(action.current||!window.confirm('Remove this highlight?'))return;
    action.current=true;setBusy(true);setError('');
    try{await data.highlights.remove(item);setView(null);refresh(n=>n+1);}
    catch{setError('Could not confirm removal.');}finally{action.current=false;setBusy(false);}
  }
  function openStory(story){
    setView(story);
    if(!story.mine)void data.viewStory(story.id,new AbortController().signal).catch(()=>{});
  }
  return <div className="fv-restored-media">
    {tiles&&<div className="profile-pair profile-tiles">
      {['Stories','Highlights'].map((name,i)=><button type="button" key={name} aria-expanded={panel===name} onClick={()=>setPanel(panel===name?null:name)}>
        <span aria-hidden="true">{i?'☆':'◉'}</span><strong>{name}</strong>
      </button>)}
    </div>}
    <section hidden={tiles&&panel!=='Stories'} aria-label="Stories"><header><h2>Stories</h2>{own&&accepted&&<button onClick={()=>setComposer(true)}>Add Story</button>}</header>
      {state.stories===null?<button onClick={()=>refresh(n=>n+1)}>Retry Stories</button>:state.stories===undefined?<p>Loading Stories…</p>:!state.stories.length?<p>No active Stories</p>:<div className="fv-media-rail">{state.stories.map(s=><button key={s.id} onClick={()=>openStory(s)}><MediaThumbnail source={s.media} type={s.type}/><small>{s.caption||'Story'}</small></button>)}</div>}
    </section>
    <section hidden={tiles&&panel!=='Highlights'} aria-label="Highlights"><header><h2>Highlights</h2></header>
      {state.highlights===null?<button onClick={()=>refresh(n=>n+1)}>Retry Highlights</button>:state.highlights===undefined?<p>Loading Highlights…</p>:!state.highlights.length?<p>No Highlights yet</p>:<div className="fv-media-rail">{state.highlights.map(h=><button disabled={busy} key={h.id} onClick={()=>openHighlight(h)}><HighlightThumbnail data={data} item={h}/><small>{h.caption||'Highlight'}</small></button>)}</div>}
    </section>
    {error&&<p role="alert">{error}</p>}
    {composer&&<StoryComposer data={data} onClose={()=>setComposer(false)} onPublished={()=>{setComposer(false);refresh(n=>n+1);}}/>}
    {view&&<StoryViewer story={view} onClose={()=>setView(null)} actions={own&&accepted?(view.highlight?<button disabled={busy} onClick={()=>remove(view.highlight)}>Remove Highlight</button>:view.mine?<button disabled={busy} onClick={()=>save(view)}>Save to Highlights</button>:null):null} error={error}/>}
  </div>;
}
