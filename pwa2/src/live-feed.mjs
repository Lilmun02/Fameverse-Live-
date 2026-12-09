// Swipe navigation stays within the selected Home live lane, not Discover.
export function swipeDirection(start,end){
  if(!start||!end)return 0;
  const dx=end.x-start.x,dy=end.y-start.y;
  if(!Number.isFinite(dx)||!Number.isFinite(dy)||Math.abs(dy)<80||Math.abs(dy)<Math.abs(dx)*1.5)return 0;
  return dy<0?1:-1;
}
export function liveLaneIds(rooms,userId){
  return [...new Set(rooms.filter(r=>r?.id&&r.host?.id&&r.host.id!==userId).map(r=>r.id))];
}
export function adjacentLiveRoom({lane,currentId,direction,activeRooms,userId}){
  if(direction!==1&&direction!==-1)return null;
  const index=lane.indexOf(currentId);
  if(index<0)return null;
  const active=new Map(activeRooms.filter(r=>r?.id&&r.host?.id&&r.host.id!==userId).map(r=>[r.id,r]));
  for(let i=index+direction;i>=0&&i<lane.length;i+=direction){
    if(active.has(lane[i]))return active.get(lane[i]);
  }
  return null;
}

// One selected lane drives both Home entry points and in-live swipe navigation.
export function selectHomeLiveLane({rooms,creators,following,lane}){
  const counts=new Map(creators.map(p=>[p.id,p.followerCount]));
  return rooms.filter(room=>lane!=='Following'||following.has(room.host.id)).sort((a,b)=>{
    const score=r=>lane==='Rising'?(r.taps??0)+(counts.has(r.host.id)&&counts.get(r.host.id)<1000?60:0):Math.min(r.taps??0,120)+(following.has(r.host.id)?90:0)+(counts.has(r.host.id)&&counts.get(r.host.id)<1000?18:0);
    return score(b)-score(a);
  });
}
