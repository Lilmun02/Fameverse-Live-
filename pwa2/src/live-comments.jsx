import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {createCommentReceiver,makeComment} from './live-comments.mjs';
import './live-comments.css';

function MiniAvatar({profile}){
  const [failed,setFailed]=useState(false);
  if(profile.avatar&&!failed){
    return <img src={profile.avatar} alt="" width="44" height="44" onError={()=>setFailed(true)}/>;
  }
  return <span className="fv-mini-avatar" aria-hidden="true">{Array.from(profile.name?.trim()||'')[0]?.toUpperCase()}</span>;
}

export function LiveComments({client,data,room,user,activity,receive,profileRequest,roomFollow,profileBlocked}){
  const [messages,setMessages]=useState([]),[text,setText]=useState(''),[ready,setReady]=useState(false),[error,setError]=useState('');
  const session=useRef(null),list=useRef(null),sending=useRef(null);
  const atBottom=useRef(true);
  const [submitting,setSubmitting]=useState(false);
  const [mini,setMini]=useState(null);
  const miniRequest=useRef(null);
  const miniHostFollow=mini?.profile?.id===room.host.id?roomFollow:null;
  const miniFollowing=miniHostFollow&&miniHostFollow.revision!==mini?.followRevision
    ?miniHostFollow.following===true:mini?.profile?.following===true;
  const miniFriends=miniFollowing&&mini?.profile?.followsBack===true;
  function closeMini(){miniRequest.current?.abort();miniRequest.current=null;setMini(null);}
  useLayoutEffect(()=>{if(profileBlocked)closeMini();},[profileBlocked]);
  async function openMini(id){
    if(profileBlocked)return;
    miniRequest.current?.abort();
    const request=new AbortController();miniRequest.current=request;
    setMini({id,loading:true});
    try{
      const profile=await data.liveMiniProfile(id,request.signal);
      if(profile?.id!==id)throw Error('Profile unavailable');
      if(!request.signal.aborted&&miniRequest.current===request)setMini({id,profile,followRevision:roomFollow?.revision});
    }catch{if(!request.signal.aborted&&miniRequest.current===request)setMini({id,error:'Profile could not load.'});}
  }
  async function followFromMiniProfile(){
    const request=miniRequest.current,profile=mini?.profile;
    if(!request||request.signal.aborted||!profile?.canFollow||miniFollowing||mini.busy||miniHostFollow?.busy)return;
    setMini(previous=>({...previous,busy:true,error:''}));
    try{
      if(miniHostFollow){if(!await miniHostFollow.followOnly())throw Error('Follow not verified');}
      else await data.toggleFollow(profile.id,true,request.signal);
      if(!request.signal.aborted)setMini(previous=>({...previous,profile:{...profile,following:true,friends:profile.followsBack},busy:false}));
    }catch{if(!request.signal.aborted)setMini(previous=>({...previous,busy:false,error:'Follow could not be updated.'}));}
  }
  useEffect(()=>{
    const controller=new AbortController();
    atBottom.current=true;sending.current=null;setSubmitting(false);setMessages([]);setReady(false);setText('');setError('');closeMini();
    const append=message=>{if(!controller.signal.aborted)setMessages(previous=>previous.some(item=>item.id===message.id)?previous:[...previous.slice(-79),message]);};
    const receiver=createCommentReceiver({lookup:id=>data.liveCommentProfile(id,controller.signal),onComment:append});
    const channel=client.channel('live-activity:'+room.id,{config:{broadcast:{ack:true,self:false}}});
    channel.on('broadcast',{event:'comment'},event=>{void receiver.receive(event.payload);});
    channel.on('broadcast',{event:'gift'},event=>receive?.current?.(event.payload));
    channel.subscribe(status=>{if(!controller.signal.aborted){setReady(status==='SUBSCRIBED');if(activity)activity.current={channel,ready:status==='SUBSCRIBED'};}});
    session.current={channel,append,signal:controller.signal};
    return ()=>{controller.abort();miniRequest.current?.abort();receiver.close();session.current=null;if(activity)activity.current=null;void client.removeChannel(channel);};
  },[client,data,room.id]);
  useEffect(()=>{if(profileRequest?.id)void openMini(profileRequest.id);},[profileRequest]);
  function trackScroll(event){const node=event.currentTarget;atBottom.current=node.scrollHeight-node.scrollTop-node.clientHeight<=24;}
  useLayoutEffect(()=>{if(list.current&&atBottom.current)list.current.scrollTop=list.current.scrollHeight;},[messages]);
  useLayoutEffect(()=>{
    const node=list.current;
    if(!node||typeof ResizeObserver==='undefined')return;
    // The keyboard can shrink the comment log even when no new message arrives.
    // Keep the latest comment pinned only if the reader was already at the bottom.
    const observer=new ResizeObserver(()=>{if(atBottom.current)node.scrollTop=node.scrollHeight;});
    observer.observe(node);
    return ()=>observer.disconnect();
  },[]);
  async function send(event){
    event.preventDefault();
    const current=session.current;
    if(sending.current||!text.trim())return;
    if(!current||!ready){setError('Comments are connecting. Try again.');return;}
    sending.current=current;setSubmitting(true);setError('');
    try{
      const [profile,policy]=await Promise.all([data.liveCommentProfile(user.id,current.signal),data.policy(current.signal)]);
      if(current.signal.aborted)return;
      if(profile?.id!==user.id||policy!=='accepted')throw Error('Comment restricted');
      const message=makeComment({profile,text});
      if(await current.channel.send({type:'broadcast',event:'comment',payload:message})!=='ok')throw Error('Send failed');
      if(!current.signal.aborted){current.append({...message,...(profile.gifterLevel>0?{gifterLevel:profile.gifterLevel}:{})});setText(previous=>previous.trim()===message.text?'':previous);}
    }catch{if(!current.signal.aborted)setError('Comment could not send.');}
    finally{if(sending.current===current){sending.current=null;if(!current.signal.aborted)setSubmitting(false);}}
  }
  return <section className="fv-live-chat">
    <div ref={list} className="fv-live-messages" role="log" aria-label="Live comments" onScroll={trackScroll}>
      {messages.map(message=><p key={message.id}><button type="button" className="fv-comment-profile-trigger" aria-label={'Open '+message.user+' profile'} onClick={()=>openMini(message.userId)} style={{background:'transparent',padding:0,minHeight:0,width:'auto',textAlign:'left',font:'inherit',textDecoration:'none',color:'inherit',overflowWrap:'anywhere'}}>{message.gifterLevel>0&&<span className="fv-gifter-badge" aria-label={'Gifter level '+message.gifterLevel}>Lv. {message.gifterLevel} </span>}<strong>{message.user}</strong> {message.text}</button></p>)}
    </div>
    {mini&&list.current?.closest('.fv-live-canvas')&&createPortal(<div className="fv-live-mini-profile" role="dialog" aria-label="Mini profile">
      {mini.loading&&<p role="status">Loading profile…</p>}
      {mini.profile&&<><div className="fv-mini-profile-identity"><MiniAvatar key={JSON.stringify([mini.profile.id,mini.profile.avatar])} profile={mini.profile}/><div className="fv-mini-copy"><strong>{mini.profile.name}</strong><div className="fv-mini-badges">{mini.profile.recognition?.owner?<span aria-label="Owner badge">Owner</span>:mini.profile.recognition?.verified?<span aria-label="Verified badge">Verified</span>:null}{mini.profile.recognition?.pioneer&&<span aria-label="Verse Pioneer badge">Verse Pioneer</span>}{mini.profile.recognition?.appreciation&&<span aria-label="Appreciation badge">Appreciation</span>}{Number.isSafeInteger(mini.profile.gifterLevel)&&mini.profile.gifterLevel>=0&&<span className="fv-gifter-badge" aria-label={'Gifter level '+mini.profile.gifterLevel}>Lv. {mini.profile.gifterLevel}</span>}</div>{mini.profile.bio&&!['admin - owner','admin-owner'].includes(mini.profile.bio.trim().toLowerCase())&&<p>{mini.profile.bio}</p>}</div></div>
        {mini.profile.id!==user.id&&!miniFriends&&mini.profile.canFollow&&<button type="button" disabled={mini.busy||miniFollowing||Boolean(miniHostFollow?.busy)} onClick={followFromMiniProfile}>Follow</button>}</>}
      {mini.error&&<p role="alert">{mini.error}</p>}
      {mini.error&&!mini.profile&&<button type="button" onClick={()=>openMini(mini.id)}>Retry</button>}
      <button type="button" onClick={closeMini}>Close</button>
    </div>,list.current.closest('.fv-live-canvas'))}
    {error&&<p role="alert">{error}</p>}
    <form onSubmit={send}>
      <input aria-label="Comment" enterKeyHint="send" placeholder="Type…" autoComplete="off" maxLength={160} value={text} onChange={event=>setText(event.target.value)}/>
      {text.trim()&&<button type="submit" aria-label="Send comment" disabled={submitting||!ready||!text.trim()} aria-busy={submitting}>{submitting?'…':'Send'}</button>}
    </form>
  </section>;
}
