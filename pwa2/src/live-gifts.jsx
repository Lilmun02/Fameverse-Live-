import {GiftPreview} from './gift-preview.jsx';
import {giftPack} from './gift-pack.mjs';
import React,{useEffect,useRef,useState} from 'react';
import {createLiveGiftData,giftRecipients,summarizeSupporters,giftTrayMediaCatalog,staffGiftSpendable} from './live-gifts-data.mjs';
import {acceptGiftReceipt,advanceGiftPlayback,watchGiftPlayback} from './live-gift-playback.mjs';
import './live-gifts.css';
import {MAX_GIFT_QUANTITY,giftQuantity,giftTotal} from './live-gift-quantity.mjs';
import {isCeoAccount} from './ceo-accounts.mjs';

function GiftThumbnail({gift,onFailure,onReady}){
  const [failed,setFailed]=useState(false);
  function decoded(event){
    const media=event.currentTarget;
    if(media.readyState>=2&&media.videoWidth>0&&media.videoHeight>0)onReady(gift.id);
  }
  // Metadata by itself does not guarantee that the browser can decode the clip.
  // Request only a preview frame rather than preloading every large animation.
  function metadata(event){
    const media=event.currentTarget;
    if(media.readyState>=2)decoded(event);
    else if(Number.isFinite(media.duration)&&media.duration>0)media.currentTime=Math.min(.1,media.duration/2);
  }
  if(gift.cinematic)return gift.video&&!failed?<video src={gift.video+'#t=0.1'} preload="metadata" muted playsInline onLoadedMetadata={metadata} onLoadedData={decoded} onSeeked={decoded} onError={()=>{setFailed(true);onFailure(gift.id);}}/>:<span className="fv-gift-preview-unavailable">Preview unavailable</span>;
  return null;
}
export function LiveGifts({client,data,room,user,participants,activeId,activity,receive,open,setOpen,onSupporters}){
  const [catalog,setCatalog]=useState(null),[balance,setBalance]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[selected,setSelected]=useState(null),[target,setTarget]=useState(null),[queue,setQueue]=useState([]);
  const repo=useRef(null),generation=useRef(null),pending=useRef(false),seen=useRef(new Set()),hostBaseline=useRef(false);
  const [category,setCategory]=useState('All'),[promo,setPromo]=useState(null),[quantity,setQuantity]=useState('1');
  const [failedMedia,setFailedMedia]=useState(new Set()),[readyMedia,setReadyMedia]=useState(new Set());
  const [catalogFailed,setCatalogFailed]=useState(false),[revision,setRevision]=useState(0);
  const scrollArea=useRef(null);
  const [preview,setPreview]=useState(null);
  const host=user.id===room.host.id;
  const canSend=isCeoAccount(user.id);
  const browsingPack=canSend&&category===null;
  const allowed=canSend?giftRecipients(room,user,activeId,participants):[];
  const recipient=allowed.includes(target)?target:allowed[0];
  const spendable=staffGiftSpendable(promo);
  const name=id=>id===user.id?'My live · QA preview':id===room.host.id?room.host.name:participants.find(p=>p.userId===id)?.name||'Co-host';
  // Both shortcuts open the same approved animation catalog; neither preselects a gift.
  const categories=['All',...new Set((catalog||[]).map(g=>g.category))];
  useEffect(()=>{scrollArea.current?.scrollTo(0,0);},[category]);
  const visible=(catalog||[]).filter(g=>category==='All'||g.category===category);
  const gift=visible.find(g=>g.id===selected&&readyMedia.has(g.id)&&!failedMedia.has(g.id));
  function mediaReady(id){setReadyMedia(previous=>previous.has(id)?previous:new Set(previous).add(id));}
  function mediaFailed(id){
    setReadyMedia(previous=>{const next=new Set(previous);next.delete(id);return next;});
    setFailedMedia(previous=>new Set(previous).add(id));
    setSelected(previous=>previous===id?null:previous);
  }
  const amount=giftQuantity(quantity),total=giftTotal(gift?.cost,amount);
  function enqueue(event){
    if(!acceptGiftReceipt(seen.current,event))return;
    setQueue(q=>[...q,event]);
  }
  useEffect(()=>{
    const c=new AbortController();generation.current=c;seen.current.clear();hostBaseline.current=false;setQueue([]);setVisibleGift(null);onSupporters?.([]);setCatalog(null);setCatalogFailed(false);setBalance(null);setError('');
    repo.current=createLiveGiftData({client,userId:user.id,room,policy:data.policy});
    const service=repo.current;
    let catalogCache=null,pollBusy=false;
    service.catalog(c.signal).then(items=>{
      if(c.signal.aborted)return;
      catalogCache=giftTrayMediaCatalog(items);
      setCatalog(catalogCache);
      void refresh();
    },()=>{if(!c.signal.aborted)setCatalogFailed(true);});
    const refresh=async()=>{
      if(!host||pollBusy||!catalogCache)return;pollBusy=true;
      try{
        const rows=await service.received(c.signal);if(c.signal.aborted)return;
        const next=await Promise.all(summarizeSupporters(rows).map(async item=>{try{return {...item,...await data.profile(item.id,c.signal)};}catch{return item;}}));
        if(c.signal.aborted)return;onSupporters?.(next);
        for(const row of [...rows].reverse()){
          const item=catalogCache.find(g=>g.id===row.gift_id);
          if(!item||seen.current.has(row.id))continue;
          if(!hostBaseline.current){seen.current.add(row.id);continue;}
          const sender=next.find(p=>p.id===row.sender_user_id);
          if(sender)enqueue({id:row.id,gift:item,sender:sender.name||'Supporter',quantity:Number(row.quantity)||1});
          else{try{const profile=await data.profile(row.sender_user_id,c.signal);if(!c.signal.aborted&&profile)enqueue({id:row.id,gift:item,sender:profile.name,quantity:Number(row.quantity)||1});}catch{}}
        }
        hostBaseline.current=true;
      }catch{}finally{pollBusy=false;}
    };
    const timer=host?setInterval(refresh,3000):null;
    return()=>{c.abort();clearInterval(timer);repo.current=null;receive.current=null;};
  },[client,data,room.id,user.id,host,revision,onSupporters]);
  // Native broadcast is a presentation signal only. Host uses verified receipts instead.
  useEffect(()=>{
    receive.current=payload=>{
      if(host||(payload?.qaHostPreview&&(!isCeoAccount(payload.senderId)||payload.senderId!==room.host.id))||typeof payload?.id!=='string'||!Number.isSafeInteger(payload.quantity)||payload.quantity<1||payload.quantity>100000)return;
      const item=catalog?.find(g=>g.id===payload.giftId),sender=participants.find(p=>p.userId===payload.senderId);
      if(item&&sender&&payload.senderId!==user.id)enqueue({id:payload.id,gift:item,sender:sender.name||'Viewer',quantity:payload.quantity});
    };
    return()=>{receive.current=null;};
  },[catalog,participants,host,user.id,receive]);
  useEffect(()=>{
    setPreview(null);setQuantity('1');setSelected(null);setCategory('All');setError('');setTarget(null);
    setFailedMedia(new Set());setReadyMedia(new Set());
    if(!open)return;
    const c=new AbortController();
    setBalance(null);setPromo(null);if(canSend)repo.current?.promoBalance(c.signal).then(n=>{if(!c.signal.aborted)setPromo(n);},()=>{if(!c.signal.aborted)setPromo(null);});
    repo.current?.balance(c.signal).then(n=>{if(!c.signal.aborted)setBalance(n);},()=>{if(!c.signal.aborted)setBalance(null);});
    return ()=>c.abort();
  },[open,revision,client,user.id,room.id,canSend]);
  async function send(){
    if(pending.current||!gift||!recipient||spendable===null||total===null||spendable<total)return;
    if(!activity.current?.ready){setError('Live gifts are connecting. Try again.');return;}
    const c=generation.current;if(!c||c.signal.aborted)return;
    pending.current=true;setBusy(true);setError('');
    try{
      const result=await repo.current.send({gift,recipient,allowed,quantity:amount,signal:c.signal});
      if(c.signal.aborted)return;
      // A profile lookup or a dropped channel ack must never hold the tray
      // open or turn an accepted transaction into a second send attempt.
      setBalance(result.balance);setPromo(null);setOpen(null);
      const profile=await data.profile(user.id,c.signal).catch(()=>null);
      if(c.signal.aborted)return;
      const id=crypto.randomUUID(),sender=profile?.name||'Viewer';
      enqueue({id,gift,sender,quantity:amount});
      void activity.current?.channel.send({type:'broadcast',event:'gift',payload:{id,sender,senderId:user.id,gifterLevel:result.level,giftId:gift.id,quantity:amount,totalCoins:total,recipientId:recipient,qaHostPreview:recipient===user.id}}).catch(()=>{});
    }catch{if(!c.signal.aborted){setError('Gift not confirmed. Check your wallet before retrying.');setBalance(null);setPromo(null);}}
    finally{pending.current=false;if(!c.signal.aborted)setBusy(false);}
  }
  const current=queue[0];
  useEffect(()=>{if(current)setPreview(null);},[current]);
  const video=useRef(null);
  const [visibleGift,setVisibleGift]=useState(null);
  const [blocked,setBlocked]=useState(null);
  async function playCurrent(){
    const media=video.current;
    if(!media||!current)return;
    try{
      await media.play();
      if(video.current===media)setBlocked(null);
    }catch(error){
      if(video.current===media&&error.name==='NotAllowedError')setBlocked(current.id);
    }
  }
  useEffect(()=>{
    if(!current)return;
    const media=video.current;
    void playCurrent();
    return ()=>{
      if(!media)return;
      media.pause();
      // The receipt owns this media element. Release detached decoders and
      // audio; do not remove src during a StrictMode effect replay.
      if(!media.isConnected){media.removeAttribute('src');media.load();}
    };
  },[current]);
  useEffect(()=>{
    if(!current||blocked===current.id)return;
    const media=video.current;
    return watchGiftPlayback(media,()=>{media?.pause();setQueue(q=>advanceGiftPlayback(q,current.id));});
  },[current,blocked]);
  const advance=event=>{event?.currentTarget?.pause();setQueue(q=>advanceGiftPlayback(q,current?.id));};
  return <>
    {current&&<div className="fv-live-gift-playback" role="status" key={current.id}><div>{current.sender} sent {current.gift.label}{current.quantity>1?' ×'+current.quantity:''}
      {blocked===current.id&&<button type="button" className="fv-play-gift" onClick={playCurrent}>Play gift with sound</button>}
    </div>{current.gift.video?<video ref={video} src={current.gift.video} autoPlay playsInline data-frame-ready={visibleGift===current.id} onPlaying={event=>{const media=event.currentTarget;if(media.readyState>=2&&media.videoWidth>0&&media.videoHeight>0)setVisibleGift(current.id);}} onEnded={advance} onError={advance}/>:null}</div>}
    {open&&browsingPack&&preview&&!current&&<GiftPreview gift={preview} onClose={()=>setPreview(null)}/>}
    {open&&!(preview&&browsingPack&&!current)&&<section className="fv-live-gift-sheet" role="dialog" aria-label="Gifts">
      <header>
        <div><small>GIFTS</small><strong>Send a Gift</strong></div>
        <span className="fv-tray-balance" aria-label="Fame Coin balance"><i aria-hidden="true">F</i>{balance===null?'Unavailable':balance.toLocaleString()}</span><button type="button" aria-label="Close gifts" disabled={busy} onClick={()=>setOpen(null)}>×</button></header>
      {(canSend||categories.length>1)&&<div className="fv-gift-tabs" aria-label="Gift categories">{categories.map(c=><button key={c} type="button" disabled={busy} aria-pressed={category===c} onClick={()=>{setCategory(c);setSelected(null);setQuantity('1');}}>{c==='All'?c:c.charAt(0).toUpperCase()+c.slice(1)}</button>)}{canSend&&<button type="button" disabled={busy} aria-pressed={browsingPack} onClick={()=>{setCategory(null);setSelected(null);setQuantity('1');}}>New gifts</button>}</div>}
      <div className="fv-gift-scroll" aria-label="Gift selection" ref={scrollArea}>
      {browsingPack?<><p>Preview only · No coins spent</p>
        <div className="fv-gift-grid">{giftPack.map(item=>
          <button key={item.id} type="button" disabled={Boolean(current)} onClick={()=>setPreview(item)}>
            <img src={item.thumbnail} width="68" height="68" alt=""/>
            <b>{item.label}</b><small>{item.cost} coins</small>
          </button>)}</div></>:<>
      {!canSend?<p>Gift sending is available to CEO test accounts only.</p>:allowed.length===0?<p>No eligible recipient in this room.</p>:<label>Send to <select value={recipient||''} disabled={busy} onChange={e=>setTarget(e.target.value)}>{allowed.map(id=><option value={id} key={id}>{name(id)}</option>)}</select></label>}
      {canSend&&<p>CEO gift test · promotional coins only.{recipient===user.id?' No creator earnings.':''}<br/>Test coins: {promo===null?'Unavailable':promo.toLocaleString()}</p>}
      {catalogFailed?<button type="button" onClick={()=>setRevision(n=>n+1)}>Retry loading gifts</button>:
        catalog===null?<p role="status">Loading gifts…</p>:<div className="fv-gift-grid">{visible.length===0&&<p role="status">No registered gifts in this category.</p>}{visible.map(g=><button type="button" key={g.id} disabled={busy||!readyMedia.has(g.id)||failedMedia.has(g.id)} aria-pressed={gift?.id===g.id} onClick={()=>{setSelected(g.id);setQuantity('1');}}><GiftThumbnail gift={g} onFailure={mediaFailed} onReady={mediaReady}/><b>{g.label}</b><small>{g.cost.toLocaleString()} coins</small></button>)}</div>}
      </>}
      </div>
      {!browsingPack&&(error||canSend&&gift)&&<footer className="fv-gift-footer">
      {error&&<p role="alert">{error}</p>}
      {canSend&&gift&&<>
        {total!==null&&spendable!==null&&spendable<total&&<p role="status">Not enough test coins.</p>}
        {total===null&&<p role="status">Enter 1–{MAX_GIFT_QUANTITY.toLocaleString()} gifts.</p>}
        <div className="fv-gift-action-row">
          <div className="fv-selected-gift" aria-label="Selected gift"><strong>{gift.label}</strong><small>{gift.cost.toLocaleString()} coins each</small></div>
          <label className="fv-gift-quantity">Custom amount<input aria-label="Gift quantity" inputMode="numeric" enterKeyHint="done" onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();e.currentTarget.blur();}}} type="number" min="1" max={MAX_GIFT_QUANTITY} step="1" value={quantity} disabled={busy} onChange={e=>setQuantity(e.target.value)}/></label>
          <button className="fv-gift-send" aria-label={busy?'Sending…':(recipient===user.id?'Test ':'Send ')+gift.label+' · '+(total===null?'—':total.toLocaleString())+' coins'} disabled={busy||!recipient||spendable===null||total===null||spendable<total} onClick={send}><strong>{busy?'Sending…':recipient===user.id?'Test':'Send'}</strong><small>{total===null?'—':total.toLocaleString()} coins</small></button>
        </div>
      </>}
      </footer>}
    </section>}
  </>;
}
