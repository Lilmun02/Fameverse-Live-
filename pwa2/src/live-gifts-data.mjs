import {packCandidate,registeredPack} from './gift-pack.mjs';
import {giftQuantity} from './live-gift-quantity.mjs';
import {isCeoAccount} from './ceo-accounts.mjs';
const integer=value=>typeof value==='string'&&/^\d+$/.test(value)?Number(value):value;
export function normalizeGiftCatalog(rows){
  if(!Array.isArray(rows))throw Error('Gift catalog unavailable');
  return rows.flatMap(row=>{
    if(!row||row.active===false||typeof row.gift_id!=='string'||!row.gift_id.trim()||
       row.gift_id.length>128||typeof row.label!=='string'||!row.label.trim())return [];
    const cost=integer(row.cost_coins);
    if(!Number.isSafeInteger(cost)||cost<=0)return [];
    // No private QA preview or test-only gift is exposed by the public tray.
    if(row.category!=null&&typeof row.category!=='string')return [];
    if(/test|private|qa/i.test(row.category||''))return [];
    let video=null;
    if(row.cinematic===true&&typeof row.video_url==='string'){
      try{
        const url=new URL(row.video_url);
        if(url.protocol==='https:'&&!url.username&&!url.password&&
          !/\.(?:png|jpe?g|webp|gif|svg|avif|bmp|ico|html?|pdf|mp3|wav|aac)$/i.test(url.pathname))video=url.href;
      }catch{}
    }
    return [{id:row.gift_id,label:row.label,cost,category:row.category||'classic',symbol:row.cinematic?null:row.symbol||null,video,cinematic:row.cinematic===true}];
  }).sort((a,b)=>a.cost-b.cost||a.label.localeCompare(b.label));
}
// Receipts keep their original labels. The active PWA catalog is shared by
// both tray entry points, wishlist, playback and the same-origin send handler.
const retired=new Set(['rose','pocket-comet','fame-burst','fameburst']);
export function giftTrayMediaCatalog(catalog){
  if(!Array.isArray(catalog))return [];
  const counts=new Map();
  for(const gift of catalog)counts.set(gift.id,(counts.get(gift.id)||0)+1);
  const packCounts=new Map();
  for(const gift of catalog){const pack=packCandidate(gift);if(pack)packCounts.set(pack.id,(packCounts.get(pack.id)||0)+1);}
  return catalog.filter(g=>counts.get(g.id)===1&&!retired.has(g.id.toLowerCase())&&
    g.cinematic===true&&typeof g.video==='string'&&g.video.length>0&&(!packCandidate(g)||(registeredPack(g)&&packCounts.get(packCandidate(g).id)===1)));
}
export function staffGiftSpendable(promo){
  return Number.isSafeInteger(promo)&&promo>=0?promo:null;
}
export function giftRecipients(room,user,activeId,participants){
  const host=room.host.id;
  return [host,activeId].filter((id,index,all)=>id&&(id!==user.id||(id===host&&isCeoAccount(user.id)))&&all.indexOf(id)===index&&(id===host||participants.some(p=>p.userId===id)));
}
export function summarizeSupporters(rows){
  const totals=new Map();
  for(const row of rows||[]){
    const coins=integer(row.coins_spent);
    if(typeof row.sender_user_id!=='string'||!Number.isSafeInteger(coins)||coins<=0)continue;
    totals.set(row.sender_user_id,(totals.get(row.sender_user_id)||0)+coins);
  }
  return [...totals].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,5).map(([id,coins])=>({id,coins}));
}
export function createLiveGiftData({client,userId,room,policy,fetchImpl=fetch}){
  async function session(signal){
    const {data,error}=await client.auth.getSession();
    if(error||signal?.aborted||data?.session?.user?.id!==userId||!data.session.access_token)throw Error('Account changed');
    return data.session.access_token;
  }
  async function read(query,signal){
    const token=await session(signal);
    const result=await query().abortSignal(signal);
    if(await session(signal)!==token||result.error)throw Error('Gift data unavailable');
    return result.data;
  }
  const rows=(recipient,signal)=>read(()=>client.from('gift_events').select('id,sender_user_id,recipient_user_id,gift_id,quantity,coins_spent,created_at').eq('room_id',room.id).eq('recipient_user_id',recipient).order('created_at',{ascending:false}).limit(500),signal);
  return {
    async catalog(signal){return normalizeGiftCatalog(await read(()=>client.rpc('get_fameverse_gift_catalog'),signal));},
    async balance(signal){const row=await read(()=>client.from('beta_coin_wallets').select('balance').eq('user_id',userId).maybeSingle(),signal);const n=integer(row?.balance);if(!Number.isSafeInteger(n)||n<0)throw Error('Wallet unavailable');return n;},
    async promoBalance(signal){const funding=await read(()=>client.rpc('get_my_coin_funding_breakdown'),signal);const row=Array.isArray(funding)?funding[0]:funding;const n=integer(row?.promo_coins);if(!Number.isSafeInteger(n)||n<0)throw Error('Promotional balance unavailable');return n;},
    async received(signal){if(userId!==room.host.id)return [];return rows(userId,signal);},
    async send({gift,recipient,allowed,quantity=1,signal}){
      const n=giftQuantity(quantity);
      if(n===null)throw Error('Invalid gift amount');
      if(!allowed.includes(recipient)||(recipient===userId&&(!isCeoAccount(userId)||room.host.id!==userId))||!gift?.id||gift.registered===false||await policy(signal)!=='accepted')throw Error('Gift is not permitted');
      const token=await session(signal);
      const live=await read(()=>client.from('live_rooms').select('id,host_user_id,status').eq('id',room.id).maybeSingle(),signal);
      if(live?.id!==room.id||live.host_user_id!==room.host.id||live.status!=='live')throw Error('Live has ended');
      if(await session(signal)!==token)throw Error('Account changed');
      // Use exactly the existing native RPC. No automatic retry after an uncertain response.
      const args={p_room_id:room.id,p_gift_id:gift.id,p_quantity:n};
      if(recipient!==room.host.id||recipient===userId)args.p_recipient_user_id=recipient;
      const response=await fetchImpl('/api/live-gift',{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(args),signal,redirect:'error'});
      const result=await response.json();
      if(!response.ok||await session(signal)!==token)throw Error('Gift not confirmed. Check your wallet before retrying.');
      const receipt=Array.isArray(result)?result[0]:result;
      const balance=integer(receipt?.wallet_balance),level=integer(receipt?.level);
      if(!Number.isSafeInteger(balance)||balance<0||!Number.isSafeInteger(level))throw Error('Gift not confirmed. Check your wallet before retrying.');
      return {balance,level};
    }
  };
}
