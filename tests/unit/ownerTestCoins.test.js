import {describe,expect,it,vi} from 'vitest'
import {issueOwnerTestCoins} from '../../src/server/ownerTestCoins.mjs'
import {fixtureOwner,fixtureAdmin} from '../fixtures/ownerPasswordToken.js'

const gate={ownerUserIds:[fixtureOwner,fixtureAdmin]}
const key='33333333-3333-4333-8333-333333333333'
const audit='44444444-4444-4444-8444-444444444444'
const command={operation:'grant_test_coins',targetId:fixtureAdmin,amount:12,
  reason:'QA test of grant issuance.',idempotencyKey:key,confirmed:true}
const receipt={actorId:fixtureOwner,targetId:fixtureAdmin,amount:12,operation:command.operation,
  idempotencyKey:key,auditId:audit,recorded:true,applied:true}
describe('owner-only noncash issuance',()=>{
  it.each([[fixtureOwner,fixtureOwner],[fixtureOwner,fixtureAdmin],[fixtureAdmin,fixtureOwner],[fixtureAdmin,fixtureAdmin]])(
    'uses verified actor %s and approved recipient %s',async(actor,target)=>{
      const rpc=vi.fn().mockResolvedValue({data:{...receipt,actorId:actor,targetId:target}})
      const [status,data]=await issueOwnerTestCoins({rpc},gate,actor,{...command,targetId:target})
      expect(status).toBe(200)
      expect(data.auditId).toBe(audit)
      expect(rpc).toHaveBeenCalledWith('owner_issue_test_coins_v1',{p_actor:actor,p_recipient:target,p_key:key,p_amount:12,p_reason:command.reason})
    })
  it('rejects arbitrary recipients and actors before the database call',async()=>{
    const rpc=vi.fn()
    for(const [actor,target] of [[fixtureOwner,key],[key,fixtureAdmin]]){
      expect((await issueOwnerTestCoins({rpc},gate,actor,{...command,targetId:target}))[0]).toBe(403)
    }
    expect(rpc).not.toHaveBeenCalled()
  })
  it.each([{amount:0},{amount:-1},{amount:1.5},{amount:'10'},{amount:1000001},{confirmed:false},{reason:'brief'},{idempotencyKey:'invalid'}])(
    'validates the grant command %o',async changes=>{
      const rpc=vi.fn()
      expect((await issueOwnerTestCoins({rpc},gate,fixtureOwner,{...command,...changes}))[0]).toBe(400)
      expect(rpc).not.toHaveBeenCalled()
    })
  it.each([{amount:13},{actorId:fixtureAdmin},{targetId:fixtureOwner},{idempotencyKey:audit},{recorded:false},{applied:false}])(
    'rejects a mismatched receipt %o',async changed=>{
      const rpc=vi.fn().mockResolvedValue({data:{...receipt,...changed}})
      expect((await issueOwnerTestCoins({rpc},gate,fixtureOwner,command))[0]).toBe(503)
    })
})
