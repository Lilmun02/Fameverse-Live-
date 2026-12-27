import {createHash} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {giftPack} from '../src/gift-pack.mjs';
const lock=JSON.parse(readFileSync(new URL('./approved-gift-assets.json',import.meta.url),'utf8'));
const directory=new URL('../public/gifts/',import.meta.url);
export function verifyApprovedGifts({pack=giftPack,read=name=>readFileSync(new URL(name,directory)),list=()=>readdirSync(directory)}={}){
  const approved=lock.approved.map(([id,label,cost])=>({id,label,cost,thumbnail:'/gifts/'+id+'.webp',video:'/gifts/'+id+'.webm',fallback:'/gifts/'+id+'.mp4'}));
  if(JSON.stringify(pack)!==JSON.stringify(approved))throw Error('CEO authorization required for approved gift identity, price or media path');
  const expected=Object.keys(lock.sha256).sort();
  if(JSON.stringify([...list()].sort())!==JSON.stringify(expected))throw Error('CEO authorization required for approved gift asset set');
  for(const name of expected){
    const actual=createHash('sha256').update(read(name)).digest('hex');
    if(actual!==lock.sha256[name])throw Error('CEO authorization required for approved gift asset: '+name);
  }
}
verifyApprovedGifts();
