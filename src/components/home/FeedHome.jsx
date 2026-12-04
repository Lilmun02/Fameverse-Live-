import {useState} from 'react'
import Stories from './Stories.jsx'
export default function FeedHome({onOpenProfile,userId,feed,followNetwork,onOpenLiveRoom,setTab,standalone,installPwa,initial}){
 const [lane,setLane]=useState('Live feed')
 const followed=new Set(followNetwork.following.map(p=>p.id))
 const rooms=feed.rooms.filter(r=>lane!=='Following'||followed.has(r.host_user_id))
 return <section className="fv-home fv-feed-home"><header className="fv-home-topbar"><h1 className="fv-wordmark">FAMEVERSE</h1><div className="fv-home-actions">{!standalone&&<button className="fv-install" onClick={installPwa}>Install</button>}<button className="fv-avatar-button" aria-label="Open profile" onClick={()=>setTab('profile')}>{initial}</button></div></header>
 <div className="fv-discover-filters" role="tablist" aria-label="Home feeds">{['Live feed','Following','Stories'].map(name=><button key={name} role="tab" aria-selected={lane===name} className={lane===name?'active':''} onClick={()=>setLane(name)}>{name}</button>)}</div>
 {lane==='Stories'?<Stories onOpenProfile={onOpenProfile} key={userId} userId={userId}/>:<section className="fv-home-section"><div className="fv-section-heading"><div><span>{lane==='Following'?'YOUR CIRCLE':'FOR YOU'}</span><h2>{lane==='Following'?'Following live':'Live now'}</h2></div></div>
 {rooms.length?<div className="fv-discover-live-grid">{rooms.map(r=><button className="fv-discover-live-card" key={r.id} onClick={()=>{window.FameverseGiftEngine?.startAudioSession?.();onOpenLiveRoom(r)}}><span className="fv-discover-live-art">{r.host.avatarUrl?<img alt="" src={r.host.avatarUrl}/>:<b>{r.host.displayName.slice(0,1)}</b>}<span className="fv-discover-live-badge">LIVE</span></span><span className="fv-discover-live-copy"><strong>{r.title}</strong><small>{r.host.displayName}</small></span></button>)}</div>:
 <div className="fv-discover-empty"><strong>{!feed.ready?'Your live feed is unavailable right now.':lane==='Following'?'Nobody you follow is live right now.':'Nobody is live right now.'}</strong><button onClick={()=>setTab('discover')}>Discover creators</button></div>}</section>}</section>
}
