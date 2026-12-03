// Native live-activity broadcasts are ephemeral, not authoritative mission evidence.
export function normalizeComment(payload){
  if(!payload||typeof payload.id!=='string'||!payload.id||payload.id.length>128||
     typeof payload.userId!=='string'||!payload.userId||typeof payload.text!=='string')return null;
  const text=payload.text.trim().slice(0,160);
  if(!text)return null;
  return {id:payload.id,userId:payload.userId,text};
}
export function createCommentReceiver({lookup,onComment,limit=500}){
  if(!Number.isSafeInteger(limit)||limit<1)throw Error('Invalid comment history limit');
  const seen=new Set(),pending=new Set();
  let active=true;
  return {
    async receive(payload){
      const message=normalizeComment(payload);
      if(!active||!message||seen.has(message.id)||pending.has(message.id)||pending.size>=limit)return false;
      pending.add(message.id);
      try{
        const profile=await lookup(message.userId);
        if(!active||profile?.id!==message.userId)return false;
        if(seen.size>=limit)seen.delete(seen.values().next().value);
        seen.add(message.id);
        onComment({...message,user:profile.name,...(Number.isSafeInteger(profile.gifterLevel)&&profile.gifterLevel>0?{gifterLevel:profile.gifterLevel}:{})});
        return true;
      }catch{return false;}
      finally{pending.delete(message.id);}
    },
    close(){active=false;seen.clear();pending.clear();}
  };
}
export function makeComment({profile,text,id=crypto.randomUUID(),gifterLevel}){
  if(!profile?.id||typeof profile.name!=='string')throw Error('Profile unavailable');
  const message=normalizeComment({id:'comment-'+id,userId:profile.id,text});
  if(!message)throw Error('Invalid comment');
  return {...message,user:profile.name,...(Number.isSafeInteger(gifterLevel)&&gifterLevel>0?{gifterLevel}:{})};
}
