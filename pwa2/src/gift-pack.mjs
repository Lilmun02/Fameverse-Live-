// Prices and identifiers from the December 23 pack. Never use these to authorize spending.
export const giftPack = [
  ["amethyst_rose","Amethyst Rose",50],
  ["crystal_heart","Crystal Heart",50],
  ["purple_shooting_star","Purple Shooting Star",50],
  ["purple_crystal_butterfly","Purple Crystal Butterfly",100],
  ["royal_crown","Royal Crown",200],
  ["mystic_dolphin","Mystic Dolphin",300],
  ["amethyst_dragon","Amethyst Dragon",400],
  ["royal_phoenix","Royal Phoenix",500],
].map(([id,label,cost])=>({
  id,label,cost,thumbnail:'/gifts/'+id+'.webp',video:'/gifts/'+id+'.webm',fallback:'/gifts/'+id+'.mp4'
}));

export function unpackAlpha(pixels,width,height){
  const stride=width*8;
  for(let y=0;y<height;y++){
    const start=y*stride;
    for(let x=start;x<start+width*4;x+=4)pixels[x+3]=pixels[x+width*4];
  }
}

// The pack identifiers identify source files only. A spendable ID is always
// obtained from the authenticated, active backend catalog.
export const approvedPackUrl=pack=>'https://fameverse.app'+pack.video;
export function packCandidate(gift){
  return giftPack.find(p=>gift?.id===p.id||gift?.label?.toLowerCase()===p.label.toLowerCase()||
    gift?.video===approvedPackUrl(p));
}
export function registeredPack(gift){
  const pack=packCandidate(gift);
  return pack&&gift.label===pack.label&&gift.cost===pack.cost&&gift.video===approvedPackUrl(pack)?pack:null;
}
// Resolve only the four known originals. A changed server asset must not play stale art.
export const legacySources=Object.freeze({
  "welcome-to-fameverse": "https://d2ol7oe51mr4n9.cloudfront.net/user_3IL6AXXAqcrsLZJmbjvrquIP0Bd/8d3fd7e2-9073-4e1b-8ef6-843a1514aae6.mp4",
  "ember-dragon": "https://d2ol7oe51mr4n9.cloudfront.net/user_3IL6AXXAqcrsLZJmbjvrquIP0Bd/6ef5d526-e0d8-42ca-a382-28d53d3fe2aa.mp4",
  "celestial-phoenix": "https://d2ol7oe51mr4n9.cloudfront.net/user_3IL6AXXAqcrsLZJmbjvrquIP0Bd/e4da59e7-2d55-4ee2-b546-cae61cf56de3.mp4",
  "abyssal-leviathan": "https://d2ol7oe51mr4n9.cloudfront.net/user_3IL6AXXAqcrsLZJmbjvrquIP0Bd/ee94db8e-08fe-4028-a641-47e8b0dc3b89.mp4"
});
export function playbackMedia(gift){
  if(Object.hasOwn(legacySources,gift.id)&&legacySources[gift.id]===gift.video){
    const stem='/legacy-gifts/'+gift.id;
    return {id:gift.id,label:gift.label,thumbnail:stem+'.webp',fallback:stem+'.mp4',portrait:true};
  }
  return registeredPack(gift);
}
export function normalGiftTray(catalog){
  const rows=catalog||[];
  const existing=rows.map(g=>({...g,key:g.id,registered:true,pack:playbackMedia(g)}));
  const used=new Set(existing.filter(g=>g.pack).map(g=>g.pack.id));
  const awaiting=giftPack.filter(p=>!used.has(p.id)).map(pack=>({
    key:'approved-source:'+pack.id,id:null,label:pack.label,cost:pack.cost,category:'fameverse',
    registered:false,pack
  }));
  return [...existing,...awaiting].sort((a,b)=>a.cost-b.cost||a.label.localeCompare(b.label));
}
