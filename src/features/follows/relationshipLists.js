export function relationshipList(view,followers,following){
  if(view==='followers')return followers
  if(view==='following')return following
  if(view==='follow-back')return followers.filter(p=>p.relation.key==='follow-back')
  if(view==='not-following-back')return following.filter(p=>p.relation.key==='unfollow')
  if(view==='friends')return following.filter(p=>p.relation.key==='friend')
  return []
}

export const relationshipDescription={
  friend:'You follow each other',
  'follow-back':'Follows you',
  unfollow:'Doesn’t follow you back',
}
