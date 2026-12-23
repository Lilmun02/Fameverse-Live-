import {createLiveGiftData} from './live-gifts-data.mjs';
export async function loadEndLiveSummary({client,data,userId,room,startedAt,endedAt,viewerCount,signal}){
  const summary={title:room.title,durationMs:Number.isFinite(startedAt)&&Number.isFinite(endedAt)&&endedAt>=startedAt?endedAt-startedAt:null,viewerCount,giftCount:null,totalGiftCoins:null,giftBreakdown:[],gifters:[],giftsAvailable:false};
  let timer;
  const request=new AbortController(),abort=()=>request.abort();
  if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});
  const deadline=new Promise(resolve=>{timer=setTimeout(()=>{abort();resolve(summary);},5000);});
  const read=(async()=>{
    try{
      const repo=createLiveGiftData({client,userId,room,policy:data.policy});
      const [rows,catalog]=await Promise.all([repo.received(request.signal),repo.catalog(request.signal)]);
      // A capped receipt response cannot establish the complete session total.
      if(!Array.isArray(rows)||rows.length>=500||request.signal.aborted)return summary;
      const gifts=new Map(),senders=new Map(),seen=new Set();
      let giftCount=0,totalGiftCoins=0;
      for(const row of rows){
        if(row.sender_user_id===userId)continue; // CEO local QA is not received gifts.
        if(seen.has(row.id))continue;
        const quantity=Number(row.quantity),coins=Number(row.coins_spent);
        if(!row.id||typeof row.sender_user_id!=='string'||!Number.isSafeInteger(quantity)||quantity<=0||!Number.isSafeInteger(coins)||coins<=0)return summary;
        seen.add(row.id);giftCount+=quantity;totalGiftCoins+=coins;
        const item=catalog.find(g=>g.id===row.gift_id);
        const gift=gifts.get(row.gift_id)||{giftId:row.gift_id,label:item?.label||row.gift_id,symbol:item?.symbol||'✦',quantity:0,totalCoins:0};
        gift.quantity+=quantity;gift.totalCoins+=coins;gifts.set(row.gift_id,gift);
        const sender=senders.get(row.sender_user_id)||{senderId:row.sender_user_id,giftCount:0,totalCoins:0};
        sender.giftCount+=quantity;sender.totalCoins+=coins;senders.set(row.sender_user_id,sender);
      }
      const gifters=await Promise.all([...senders.values()].map(async item=>{
        const name=await data.profile(item.senderId,request.signal).then(p=>p?.name,()=>null);
        return {...item,sender:name||'Supporter'};
      }));
      if(request.signal.aborted)return summary;
      return {...summary,giftsAvailable:true,giftCount,totalGiftCoins,giftBreakdown:[...gifts.values()].sort((a,b)=>b.totalCoins-a.totalCoins),gifters:gifters.sort((a,b)=>b.totalCoins-a.totalCoins)};
    }catch{return summary;}
  })();
  return Promise.race([read,deadline]).finally(()=>{clearTimeout(timer);signal?.removeEventListener('abort',abort);});
}
