import {supabase} from './supabase.js'

export const FIRST_VERSE_MISSIONS=Object.freeze([
  {key:'host_10_comment',title:'Go live',detail:'Go live for 10 minutes and receive at least one comment.',required:true},
  {key:'watch_5_likes_10',title:'Support a live',detail:'Watch a live for 5 minutes. Giving 10 likes is optional.',required:true},
  {key:'story_12h',title:'Share a story',detail:'Post a story and keep it available for 12 hours.',required:true},
  {key:'cohost_10_or_host_30',title:'Spend time live',detail:'Co-host for 10 minutes or go live for 30 minutes.',required:true},
  {key:'open_5_days',title:'Come back to Fameverse',detail:'Open Fameverse on 5 different days.',required:true},
])
const keys=new Set(FIRST_VERSE_MISSIONS.map(m=>m.key))
export function normalizeFirstVerseStatus(row){
  if(!row||row.mission_version!==2||typeof row.enrolled!=='boolean'||!Array.isArray(row.completed_missions))throw Error('First Verse activity status unavailable')
  const completed=new Set(row.completed_missions.filter(key=>keys.has(key)))
  if(Number(row.required_total)!==5||Number(row.completed_required)!==completed.size)throw Error('Invalid First Verse progress')
  if(row.badge_unlocked===true&&completed.size!==5&&row.previous_badge!==true)throw Error('Invalid First Verse award')
  return {enrolled:row.enrolled,memberStatus:row.member_status||null,completedRequired:completed.size,requiredTotal:5,completedOptional:0,badgeUnlocked:row.badge_unlocked===true,previousBadge:row.previous_badge===true,completed,progress:completed.size/5}
}
export async function loadFirstVerseStatus(userId){
  const verify=async()=>{
    const {data,error}=await supabase.auth.getSession()
    if(error||!userId||data?.session?.user?.id!==userId)throw Error('First Verse account changed')
  }
  await verify()
  const {data,error}=await supabase.rpc('get_first_verse_activity_status_v2')
  if(error)throw error
  await verify()
  if(!Array.isArray(data)||data.length!==1)throw Error('First Verse activity status unavailable')
  return normalizeFirstVerseStatus(data[0])
}
