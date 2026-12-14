import {supabase} from '../supabase.js'
import {nonnegativeInteger} from './walletSummary.js'
import {requireSettingsAccount} from './settingsBalance.js'
import {loadFirstVerseStatus} from '../firstVerse.js'

const statuses=new Set(['unverified','pending','verified','needs_info','rejected','suspended'])
export function normalizeVerification(row){
  const followers=nonnegativeInteger(row?.follower_count),followerRequirement=nonnegativeInteger(row?.follower_requirement)
  const coins=nonnegativeInteger(row?.eligible_received_coins),coinRequirement=nonnegativeInteger(row?.received_coins_requirement)
  if(!statuses.has(row?.verification_status)||[followers,followerRequirement,coins,coinRequirement].includes(null)||typeof row.eligible!=='boolean')throw Error('Invalid verification status')
  return {status:row.verification_status,followers,followerRequirement,coins,coinRequirement,eligible:row.eligible&&followers>=followerRequirement&&coins>=coinRequirement,note:typeof row.public_note==='string'?row.public_note:null}
}

export async function loadCreatorVerification(userId){
  await requireSettingsAccount(userId)
  const [result,verse,gate]=await Promise.all([
    supabase.rpc('get_creator_verification_progress'),
    loadFirstVerseStatus(userId).catch(()=>null),
    supabase.rpc('get_creator_verification_gate_v2')
  ])
  await requireSettingsAccount(userId)
  if(result.error||!Array.isArray(result.data)||result.data.length!==1)throw Error('Verification could not load')
  return {...normalizeVerification(result.data[0]),firstVerse:verse?.badgeUnlocked===true,firstVerseKnown:verse!==null,
    requestReady:!gate.error&&gate.data===true}
}

export function canRequestVerification(progress){
  return Boolean(progress?.eligible&&progress.firstVerse&&progress.requestReady&&['unverified','rejected','needs_info'].includes(progress.status))
}

export async function submitCreatorVerification(userId){
  const current=await loadCreatorVerification(userId)
  if(!canRequestVerification(current))throw Error('Verification requirements not met')
  const {data,error}=await supabase.rpc('request_creator_verification_v2')
  if(error||!['pending','verified'].includes(data))throw Error('Verification request not confirmed')
  const verified=await loadCreatorVerification(userId)
  if(verified.status!==data)throw Error('Verification request not confirmed')
  return verified
}
