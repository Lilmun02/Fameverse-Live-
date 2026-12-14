import {describe,expect,it,vi} from 'vitest'
vi.mock('../../src/services/supabase.js',()=>({supabase:{}}))
import {normalizeVerification,canRequestVerification} from '../../src/services/economy/creatorVerification.js'
describe('Creator verification',()=>{
 const row={verification_status:'unverified',follower_count:100,follower_requirement:100,eligible_received_coins:500000,received_coins_requirement:500000,eligible:true}
 it('preserves verified server thresholds',()=>{
   const p=normalizeVerification(row)
   expect(p).toMatchObject({followers:100,followerRequirement:100,coins:500000,coinRequirement:500000,eligible:true})
   expect(normalizeVerification({...row,follower_count:99}).eligible).toBe(false)
   expect(()=>normalizeVerification({...row,eligible_received_coins:null})).toThrow()
 })
 it('requires backend readiness and an earned First Verse badge',()=>{
   const p={...normalizeVerification(row),firstVerse:true,requestReady:true}
   expect(canRequestVerification(p)).toBe(true)
   for(const patch of [{firstVerse:false},{requestReady:false},{eligible:false},{status:'pending'},{status:'verified'},{status:'suspended'}])expect(canRequestVerification({...p,...patch})).toBe(false)
 })
})
