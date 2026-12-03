// Native live-activity broadcasts are ephemeral, not authoritative mission evidence.
export function normalizeComment(payload){
  if(!payload||typeof payload.id!=='string'||!payload.id||payload.id.length>128||
     typeof payload.userId!=='string'||!payload.userId||typeof payload.text!=='string')return null;
  const text=payload.text.trim().slice(0,160);
  if(!text)return null;
  return {id:payload.id,userId:payload.userId,text};
}
export function createCommentReceiver({lookup,onComment,limit=500}){
  const seen=new Set();
  let active=true;
  return {
    async receive(payload){
      const message=normalizeComment(payload);
      if(!active||!message||seen.has(message.id)||seen.size>=limit)return false;
      seen.add(message.id);
      try{
        const profile=await lookup(message.userId);
        if(!active||profile?.id!==message.userId)return false;
        onComment({...message,user:profile.name});
        return true;
      }catch{return false;}
    },
    close(){active=false;seen.clear();}
  };
}
export function makeComment({profile,text,id=crypto.randomUUID(),gifterLevel}){
  if(!profile?.id||typeof profile.name!=='string')throw Error('Profile unavailable');
  const message=normalizeComment({id:'comment-'+id,userId:profile.id,text});
  if(!message)throw Error('Invalid comment');
  return {...message,user:profile.name,...(Number.isSafeInteger(gifterLevel)&&gifterLevel>0?{gifterLevel}:{})};
}
