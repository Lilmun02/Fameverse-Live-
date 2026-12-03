import React,{useEffect,useRef,useState} from 'react';
import {createCommentReceiver,makeComment} from './live-comments.mjs';
import './live-comments.css';

export function LiveComments({client,data,room,user}){
  const [messages,setMessages]=useState([]),[text,setText]=useState(''),[ready,setReady]=useState(false),[error,setError]=useState('');
  const session=useRef(null),list=useRef(null),sending=useRef(false);
  useEffect(()=>{
    const controller=new AbortController();
    const append=message=>{if(!controller.signal.aborted)setMessages(previous=>previous.some(item=>item.id===message.id)?previous:[...previous.slice(-79),message]);};
    const receiver=createCommentReceiver({lookup:id=>data.profile(id,controller.signal),onComment:append});
    const channel=client.channel('live-activity:'+room.id,{config:{broadcast:{ack:true,self:false}}});
    channel.on('broadcast',{event:'comment'},event=>{void receiver.receive(event.payload);});
    channel.subscribe(status=>{if(!controller.signal.aborted)setReady(status==='SUBSCRIBED');});
    session.current={channel,append,signal:controller.signal};
    return ()=>{controller.abort();receiver.close();session.current=null;void client.removeChannel(channel);};
  },[client,data,room.id]);
  useEffect(()=>{if(list.current)list.current.scrollTop=list.current.scrollHeight;},[messages]);
  async function send(event){
    event.preventDefault();
    const current=session.current;
    if(!current||sending.current||!ready||!text.trim())return;
    sending.current=true;setError('');
    try{
      const [profile,policy]=await Promise.all([data.profile(user.id,current.signal),data.policy(current.signal)]);
      if(current.signal.aborted)return;
      if(profile?.id!==user.id||policy!=='accepted')throw Error('Comment restricted');
      const message=makeComment({profile,text});
      if(await current.channel.send({type:'broadcast',event:'comment',payload:message})!=='ok')throw Error('Send failed');
      if(!current.signal.aborted){current.append(message);setText(previous=>previous.trim()===message.text?'':previous);}
    }catch{if(!current.signal.aborted)setError('Comment could not send.');}
    finally{sending.current=false;}
  }
  return <section className="fv-live-chat">
    <div ref={list} className="fv-live-messages" role="log" aria-label="Live comments">
      {messages.map(message=><p key={message.id}><strong>{message.user}</strong> {message.text}</p>)}
    </div>
    {error&&<p role="alert">{error}</p>}
    <form onSubmit={send}>
      <input aria-label="Comment" placeholder="Say something…" maxLength={160} value={text} onChange={event=>setText(event.target.value)}/>
      <button type="submit" disabled={!ready||!text.trim()} aria-label="Send comment">➤</button>
    </form>
  </section>;
}
