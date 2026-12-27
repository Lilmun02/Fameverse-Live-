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
