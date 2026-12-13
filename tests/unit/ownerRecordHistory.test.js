import {afterEach,describe,expect,it,vi} from 'vitest'
import {ownerRecordHistory} from '../../src/server/ownerRecordHistory.mjs'
afterEach(()=>vi.unstubAllEnvs())
describe('protected section history',()=>{
  it('uses a fixed payout projection and bounded window',async()=>{
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY','fixture')
    const range=vi.fn().mockResolvedValue({data:[],count:0})
    const query={order:()=>query,range}
    const select=vi.fn(()=>query)
    const from=vi.fn(()=>({select}))
    const [status,result]=await ownerRecordHistory(()=>({from}),{section:'finance',history:'payouts',page:2})
    expect(status).toBe(200)
    expect(from).toHaveBeenCalledWith('creator_payout_requests')
    expect(result.fields).toContain('provider_status_updated_at')
    expect(result.fields).not.toContain('payout_recipient')
    expect(range).toHaveBeenCalledWith(50,74)
  })
  it.each([{history:'payouts',section:'users',page:0},{history:'__proto__',section:'finance',page:0},
    {history:'payouts',section:'finance',page:201},{history:'coins',section:'gifts',page:0,targetId:'x'}])(
    'denies unsupported views or filters before database access',async body=>{
      const server=vi.fn()
      expect((await ownerRecordHistory(server,body))[0]).toBe(400)
      expect(server).not.toHaveBeenCalled()
    })
})
