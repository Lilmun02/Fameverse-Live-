import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {liveLaneIds,adjacentLiveRoom} from './live-feed.mjs';
import {LiveErrorBoundary} from './live-error-boundary.jsx';
import { createCommunityData } from './community-data.mjs';
import './community.css';
import { NativeProfile } from './native-profile.jsx';
import { NativeSettings } from './native-settings.jsx';
import { RankingsSheet } from './rankings-sheet.jsx';
import { LiveSetup } from './live-setup.jsx';
import { StoryComposer } from './story-composer.jsx';
import {useDailyOpen} from './use-daily-open.js';
import {StoryViewer} from './recovered/StoryViewer.jsx';

const HostLive=lazy(()=>import('./host-live.jsx').then(module=>({default:module.HostLive})));
const ViewerLive=lazy(()=>import('./viewer-live.jsx').then(module=>({default:module.ViewerLive})));
const nav = [['home','Home'],['discover','Discover'],['live','Live'],['profile','Profile']];
const icons = {
  home: <path d="M3 10.8 12 3l9 7.8v9.7H15v-6H9v6H3z"/>,
  discover: <><circle cx="12" cy="12" r="9"/><path d="m16 8-2.5 5.5L8 16l2.5-5.5z"/></>,
  live: <><rect x="3" y="6" width="14" height="12" rx="3"/><path d="m17 10 4-2v8l-4-2z"/></>,
  profile: <><circle cx="12" cy="8" r="4"/><path d="M4 21c.8-4.2 3.5-6.3 8-6.3s7.2 2.1 8 6.3"/></>,
};
function NavIcon({ name }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">{icons[name]}</svg>;
}
function Avatar({ profile, large = false }) {
  const [failed, setFailed] = useState(false);
  return <span className={'community-avatar' + (large ? ' large' : '')}>
    {profile.avatar && !failed ? <img src={profile.avatar} alt="" onError={() => setFailed(true)}/> : profile.name.slice(0,1).toUpperCase()}
  </span>;
}
function DataPanel({ load, children, showRefresh=true }) {
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState({ loading: true });
  useEffect(() => {
    const controller = new AbortController();
    setState({ loading: true });
    load(controller.signal).then(data => {
      if (!controller.signal.aborted) setState({ data });
    }, () => {
      if (!controller.signal.aborted) setState({ error: true });
    });
    return () => controller.abort();
  }, [load, revision]);
  if (state.loading) return <p role="status" className="community-message">Loading…</p>;
  if (state.error) return <div className="community-message" role="alert">Could not load this section.<button onClick={() => setRevision(n => n+1)}>Retry</button></div>;
  return <>{showRefresh&&<button className="community-refresh" onClick={() => setRevision(n => n+1)}>Refresh</button>}{children(state.data)}</>;
}
function CreatorRow({ profile, onOpen }) {
  return <button type="button" className="creator-row" onClick={() => onOpen(profile)}>
    <Avatar key={profile.id + profile.avatar} profile={profile}/><span><strong>{profile.name}</strong>{profile.username && <small>@{profile.username}</small>}</span><span aria-hidden="true">›</span>
  </button>;
}
function RoomList({ rooms, onOpen, onWatch }) {
  if (!rooms.length) return <p className="community-message">No creators are live right now.</p>;
  return <div className="community-list">{rooms.map(room => <article key={room.id} className="live-card">
    <button type="button" className="live-room-open" onClick={()=>onWatch(room)}><span className="live-indicator">LIVE</span><h3>{room.title}</h3></button>
    <CreatorRow profile={room.host} onOpen={onOpen}/>
  </article>)}</div>;
}
function DiscoverCreator({profile,following,allowed,data,onOpen,onChanged}){
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const pending=React.useRef(null);
  useEffect(()=>()=>pending.current?.abort(),[]);
  async function toggle(){
    if(!allowed||pending.current)return;
    const controller=new AbortController();pending.current=controller;setBusy(true);setError('');
    try{await data.toggleFollow(profile.id,!following,controller.signal);if(!controller.signal.aborted)onChanged(profile.id,!following);}
    catch{if(!controller.signal.aborted)setError('Follow could not be updated.');}
    finally{if(!controller.signal.aborted){pending.current=null;setBusy(false);}}
  }
  return <article className="fv-discover-creator"><button type="button" className="fv-discover-identity" onClick={()=>onOpen(profile)}><Avatar profile={profile}/><span><strong>{profile.name}</strong><small>{profile.username?'@'+profile.username:''}</small>{profile.followerCount!==null&&<small>{profile.followerCount} followers</small>}</span></button>{allowed&&<button type="button" className="fv-discover-follow" aria-pressed={following} disabled={busy} onClick={toggle}>{busy?'Updating…':following?'Following':'Follow'}</button>}{error&&<p role="alert">{error}</p>}</article>;
}
function Discover({ data, userId, onOpen, onWatch, onProfile }) {
  const [ranksOpen, setRanksOpen] = useState(false);
  const [profile,setProfile]=useState(null),[accepted,setAccepted]=useState(false),[overrides,setOverrides]=useState({});
  useEffect(()=>{const c=new AbortController();data.profile(userId,c.signal).then(p=>{if(!c.signal.aborted&&p?.id===userId)setProfile(p);},()=>{});data.policy(c.signal).then(value=>{if(!c.signal.aborted)setAccepted(value==='accepted');},()=>{});return()=>c.abort();},[data,userId]);
  const [query, setQuery] = useState('');
  const [submitted,setSubmitted]=useState('');
  const [filter,setFilter]=useState('All');
  const [revision,setRevision]=useState(0);
  const load=useMemo(()=>async signal=>{
    const [rooms,creators,following]=await Promise.all([
      filter==='Creators'?Promise.resolve([]):data.rooms(signal),
      filter==='Live'?Promise.resolve([]):data.discoverCreators(submitted,signal),
      data.followingIds(signal)
    ]);
    const needle=submitted.toLowerCase().replace(/^@/,'');
    const matches=values=>!needle||values.some(value=>String(value||'').toLowerCase().includes(needle));
    const filteredRooms=rooms.filter(room=>matches([room.title,room.host.name,room.host.username])&&(filter!=='Following'||following.has(room.host.id)));
    const filteredCreators=creators.filter(profile=>filter!=='Following'||following.has(profile.id));
    if(filter==='Rising')filteredCreators.sort((a,b)=>(a.followerCount??Infinity)-(b.followerCount??Infinity));
    else filteredCreators.sort((a,b)=>(b.followerCount??-1)-(a.followerCount??-1));
    return {rooms:filteredRooms,creators:filteredCreators,following};
  },[data,submitted,filter]);
  return <>
    <header className="native-discover-top"><div><small>FAMEVERSE</small><h1>Discover</h1><p>Search on purpose. Find somebody new.</p></div>
      <button type="button" className="community-link" onClick={()=>setRanksOpen(true)}>Ranks</button><button type="button" className="fv-discover-profile" aria-label="Open profile" onClick={onProfile}>{profile?<Avatar profile={profile}/>:<NavIcon name="profile"/>}</button></header>
    {ranksOpen&&<RankingsSheet data={data} onClose={()=>setRanksOpen(false)}/>}
    <form className="native-discover-search" onSubmit={e=>{e.preventDefault();setSubmitted(query.trim());setRevision(n=>n+1);}}>
      <input aria-label="Search creators, handles or live titles" type="search" maxLength={80} value={query} onChange={e=>{setQuery(e.target.value);if(!e.target.value)setSubmitted('');}} placeholder="Search creators, handles or live titles"/>
      <button type="submit" aria-label="Search">⌕</button>
    </form>
    <div className="native-discover-filters" role="group" aria-label="Discover filters">{['All','Live','Creators','Rising','Following'].map(label=><button key={label} type="button" aria-pressed={filter===label} onClick={()=>setFilter(label)}>{label}</button>)}</div>
    <DataPanel key={filter+':'+submitted+':'+revision} load={load} showRefresh={false}>{result=><>
      {filter!=='Creators'&&<><div className="native-home-section"><small>LIVE NOW</small><h2>{submitted?'Live matches':'Streams to explore'}</h2></div>{result.rooms.length?<div className="native-discover-grid">{result.rooms.map(room=><article className="live-card" key={room.id}><button type="button" className="live-room-open" onClick={()=>onWatch(room)}><span className="live-indicator">LIVE</span><h3>{room.title}</h3></button><CreatorRow profile={room.host} onOpen={onOpen}/></article>)}</div>:<p className="community-message">No matching live rooms</p>}</>}
      {filter!=='Live'&&<><div className="native-home-section"><small>{filter==='Rising'?'RISING CREATORS':'PEOPLE'}</small><h2>{submitted?'Creator matches':'Creators to discover'}</h2></div>{result.creators.length?<div className="community-list">{result.creators.filter(p=>filter!=='Following'||overrides[p.id]!==false).map(p=><DiscoverCreator key={p.id} profile={p} following={overrides[p.id]??result.following.has(p.id)} allowed={accepted} data={data} onOpen={onOpen} onChanged={(id,value)=>setOverrides(previous=>({...previous,[id]:value}))}/>)}</div>:<p className="community-message">No creators in this filter yet</p>}</>}
    </>}</DataPanel>
  </>;
}
// Native home uses its own profile-aware top bar, not a global website header.
function HomeTopBar({data,userId,onProfile}) {
  const [profile,setProfile]=useState(null);
  useEffect(()=>{
    const controller=new AbortController();
    data.profile(userId,controller.signal).then(value=>{
      if(!controller.signal.aborted&&value?.id===userId)setProfile(value);
    },()=>{});
    return ()=>controller.abort();
  },[data,userId]);
  return <header className="native-home-top">
    <span className="native-home-mark" aria-hidden="true">F</span>
    <span className="native-home-brand"><strong>FAMEVERSE</strong><small>LIVE + STORIES</small></span>
    <button type="button" aria-label="Open profile" onClick={onProfile}>{profile?<Avatar key={profile.id+String(profile.avatar)} profile={profile}/>:<NavIcon name="profile"/>}</button>
  </header>;
}
function Home({data,userId,onOpen,onWatch,onDiscover,onProfile}) {
  const [feed,setFeed]=useState('Live Feed'),[lane,setLane]=useState('For You'),[story,setStory]=useState(null),[storyQueue,setStoryQueue]=useState([]);
  const [composer,setComposer]=useState(false),[storyRevision,setStoryRevision]=useState(0);
  const [canPost,setCanPost]=useState(false);
  const [homeRevision,setHomeRevision]=useState(0);
  const touchStart=React.useRef(null);
  function startPull(event){const point=event.touches[0];touchStart.current=window.scrollY<=0&&point?{x:point.clientX,y:point.clientY}:null;}
  function endPull(event){const start=touchStart.current,point=event.changedTouches[0];touchStart.current=null;if(start&&point&&point.clientY-start.y>90&&Math.abs(point.clientX-start.x)<45){setStoryRevision(n=>n+1);setHomeRevision(n=>n+1);}}
  useEffect(()=>{const controller=new AbortController();data.policy(controller.signal).then(value=>{if(!controller.signal.aborted)setCanPost(value==='accepted');},()=>{});return()=>controller.abort();},[data]);
  const load=useMemo(()=>async signal=>{
    const [rooms,creators,following]=await Promise.all([data.rooms(signal),data.discoverCreators('',signal),data.followingIds(signal)]);
    return {rooms,creators,following};
  },[data]);
  function openStory(value,queue){
    if(queue)setStoryQueue(queue);
    setStory(value);
    if(!value.mine)void data.viewStory(value.id,new AbortController().signal).catch(()=>{});
  }
  return <div onTouchStart={startPull} onTouchEnd={endPull} onTouchCancel={()=>{touchStart.current=null;}}><HomeTopBar data={data} userId={userId} onProfile={onProfile}/>
    <div className="fv-home-switch" role="group" aria-label="Feed">{['Live Feed','Story Feed'].map(label=><button type="button" key={label} aria-pressed={feed===label} onClick={()=>setFeed(label)}>{label==='Live Feed'?'▣':'▤'} {label}</button>)}</div>
    <DataPanel key={storyRevision} load={data.stories} showRefresh={false}>{stories=>{
      const newest=new Map();
      for(const item of [...stories].sort((a,b)=>Date.parse(b.created)-Date.parse(a.created)))if(!newest.has(item.owner))newest.set(item.owner,item);
      const groups=[...newest.values()].sort((a,b)=>Number(b.mine)-Number(a.mine)||Number(a.viewed)-Number(b.viewed));
      return feed==='Live Feed'?<div className="fv-home-rail">{canPost&&<button type="button" className="fv-home-bubble fv-add-story" onClick={()=>setComposer(true)}><span className="community-avatar">+</span><small>Add Story</small></button>}{groups.map(item=><button type="button" className="fv-home-bubble" key={item.id} onClick={()=>openStory(item,stories.filter(s=>s.owner===item.owner).sort((a,b)=>Date.parse(a.created)-Date.parse(b.created)))}><Avatar profile={{id:item.owner,name:item.name,avatar:item.avatar}}/><small>{item.mine?'Your Story':item.name}</small></button>)}</div>:<>
        <div className="fv-home-section-row"><div className="native-home-section"><small>STORY FEED</small><h1>Stories from Fameverse</h1></div>{canPost&&<button type="button" onClick={()=>setComposer(true)}>+ Story</button>}</div>
        {groups.length?groups.map(item=><button key={item.id} type="button" className="fv-story-card" onClick={()=>openStory(item,stories.filter(s=>s.owner===item.owner).sort((a,b)=>Date.parse(a.created)-Date.parse(b.created)))}>{item.type==='photo'&&<img src={item.media} alt=""/>}<strong>{item.name}</strong><p>{item.caption}</p></button>):<div className="community-message">No active Stories yet</div>}
      </>;
    }}</DataPanel>
    {feed==='Live Feed'&&<DataPanel key={homeRevision} load={load} showRefresh={false}>{({rooms,creators,following})=>{
      const counts=new Map(creators.map(p=>[p.id,p.followerCount]));
      const ranked=rooms.filter(room=>lane!=='Following'||following.has(room.host.id)).sort((a,b)=>{
        const score=r=>lane==='Rising'?(r.taps??0)+(counts.has(r.host.id)&&counts.get(r.host.id)<1000?60:0):Math.min(r.taps??0,120)+(following.has(r.host.id)?90:0)+(counts.has(r.host.id)&&counts.get(r.host.id)<1000?18:0);
        return score(b)-score(a);
      });
      return <>
        <div className="native-home-section"><small>LIVE NOW</small><h1>Happening right now</h1></div>
        {rooms.length?<div className="fv-home-rail">{rooms.map(room=><button type="button" key={room.id} className="fv-home-bubble" onClick={()=>onWatch(room,rooms)}><Avatar profile={room.host}/><span className="live-indicator">LIVE</span><small>{room.host.name}</small></button>)}</div>:<div className="community-message"><strong>Nobody is live yet</strong><p>Creators will appear here as soon as they go live.</p></div>}
        <div className="fv-home-lanes" role="group" aria-label="Live recommendations">{['For You','Following','Rising'].map(label=><button type="button" key={label} aria-pressed={lane===label} onClick={()=>setLane(label)}>{label}</button>)}</div>
        {ranked.length?<RoomList rooms={ranked.slice(0,8)} onOpen={onOpen} onWatch={room=>onWatch(room,ranked)}/>:<div className="community-message"><strong>{lane==='Following'?'Nobody you follow is live':'No recommendations yet'}</strong><p>Try another feed or discover more creators.</p></div>}
        <div className="fv-home-section-row"><div className="native-home-section"><small>DISCOVER PEOPLE</small><h2>Creators to know</h2></div><button type="button" onClick={onDiscover}>See more</button></div>
        {creators.length?<div className="fv-home-rail">{creators.slice(0,6).map(profile=><button type="button" className="fv-home-creator" key={profile.id} onClick={()=>onOpen(profile)}><Avatar profile={profile}/><strong>{profile.name}</strong><small>{profile.username?'@'+profile.username:''}</small></button>)}</div>:<p className="community-message">Suggestions are warming up</p>}
      </>;
    }}</DataPanel>}
    {composer&&<StoryComposer data={data} onClose={()=>setComposer(false)} onPublished={()=>{setComposer(false);setFeed("Story Feed");setStoryRevision(n=>n+1);}}/>}
    {story&&<StoryViewer story={story} onClose={()=>setStory(null)}
      onPrevious={storyQueue.findIndex(s=>s.id===story.id)>0?()=>openStory(storyQueue[storyQueue.findIndex(s=>s.id===story.id)-1]):undefined}
      onNext={storyQueue.findIndex(s=>s.id===story.id)<storyQueue.length-1?()=>openStory(storyQueue[storyQueue.findIndex(s=>s.id===story.id)+1]):undefined}/>}
  </div>;
}
function Inbox({ data }) {
  return <><h1>Inbox</h1><h2>System notifications</h2><DataPanel load={data.notices}>{notices =>
    notices.length ? <div className="community-list">{notices.map(n => <article className="notice-card" key={n.id}><h3>{n.title}</h3><p>{n.summary}</p>{n.version_label && <small>{n.version_label}</small>}</article>)}</div> : <p className="community-message">No published system updates right now.</p>
  }</DataPanel></>;
}
export function CommunityApp({ client, user }) {
  const data = useMemo(() => createCommunityData(client, user.id), [client, user.id]);
  useDailyOpen(user.id);
  const [settingsPage,setSettingsPage]=useState('');
  const openSettings=page=>{setSettingsPage(typeof page==='string'?page:'');setSelected(null);setTab('settings');};
  const [tab, setTab] = useState('home');
  const [selected, setSelected] = useState(null);
  const [watching,setWatching]=useState(null);
  const [liveLane,setLiveLane]=useState([]);
  function watch(room,rooms=[]){setLiveLane(liveLaneIds(rooms,user.id));setWatching(room);}
  async function resolveNext(direction,signal){const rooms=await data.rooms(signal);return adjacentLiveRoom({lane:liveLane,currentId:watching?.id,direction,activeRooms:rooms,userId:user.id});}
  const [broadcasting,setBroadcasting]=useState(null);
  const closeHost=React.useCallback(()=>setBroadcasting(null),[]);
  const closeLive=React.useCallback(()=>setWatching(null),[]);
  const openCreator = profile => setSelected(profile);
  const navigate = page => { setSelected(null); setTab(page); };
  if(broadcasting)return <LiveErrorBoundary key="host" onExit={closeHost}><Suspense fallback={<div role="status">Preparing live…</div>}><HostLive data={data} client={client} user={user} draft={broadcasting.draft} profile={broadcasting.profile} onExit={closeHost}/></Suspense></LiveErrorBoundary>;
  if(watching)return <LiveErrorBoundary key={watching.id} onExit={closeLive}><Suspense fallback={<div role="status">Connecting…</div>}><ViewerLive key={watching.id} room={watching} client={client} user={user} data={data} onExit={closeLive} resolveNext={liveLane.length>1?resolveNext:undefined} onSwitch={setWatching}/></Suspense></LiveErrorBoundary>;
  const detail=Boolean(selected)||tab==='settings'||tab==='inbox';
  return <div className="community-app">
    <main className={'community-main'+(detail?' community-detail':'')}>
      {selected ? <><button className="community-back" onClick={() => setSelected(null)}>‹ Back</button><NativeProfile key={selected.id} id={selected.id} data={data} own={selected.id===user.id} onInbox={()=>navigate('inbox')} onSettings={openSettings}/></> :
        tab === 'home' ? <Home data={data} userId={user.id} onOpen={openCreator} onWatch={watch} onDiscover={()=>navigate('discover')} onProfile={()=>navigate('profile')}/> :
        tab === 'discover' ? <Discover data={data} userId={user.id} onOpen={openCreator} onWatch={room=>watch(room)} onProfile={()=>navigate('profile')}/> :
        tab === 'live' ? <LiveSetup data={data} user={user} onBroadcast={setBroadcasting}/> :
        tab === 'profile' ? <NativeProfile key={user.id} data={data} id={user.id} own onInbox={()=>navigate('inbox')} onSettings={openSettings}/> :
        tab === 'settings' ? <NativeSettings data={data} client={client} user={user} initialPage={settingsPage} onBack={()=>navigate('profile')}/> : <><button className="community-back" onClick={()=>navigate('profile')}>‹ Profile</button><Inbox data={data}/></>}
    </main>
    {!detail&&<nav className="community-nav" aria-label="Primary">{nav.map(([key,label]) => <button key={key} aria-current={tab === key && !selected ? 'page' : undefined} onClick={() => navigate(key)}><span className="native-nav-indicator"><NavIcon name={key}/></span><small>{label}</small></button>)}</nav>}
  </div>;
}
