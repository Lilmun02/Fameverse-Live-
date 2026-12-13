import {beforeEach,describe,expect,it,vi} from 'vitest'
const {getSession,rpc}=vi.hoisted(()=>({getSession:vi.fn(),rpc:vi.fn()}))
vi.mock('../../src/services/supabase.js',()=>({supabase:{auth:{getSession},rpc}}))
import {recordFirstVerseMission,loadFirstVerseStatus} from '../../src/services/firstVerse.js'
const identity=id=>({data:{session:{user:{id}}},error:null})
beforeEach(()=>{vi.resetAllMocks();getSession.mockResolvedValue(identity('member-a'))})
describe('First Verse mission account scope',()=>{
  it('does not permanently suppress a rejected mission',async()=>{
    rpc.mockResolvedValueOnce({data:[{accepted:false}],error:null}).mockResolvedValueOnce({data:[{accepted:true}],error:null})
    expect(await recordFirstVerseMission('browse_home','member-a')).toBe(false)
    expect(await recordFirstVerseMission('browse_home','member-a')).toBe(true)
    expect(rpc).toHaveBeenCalledTimes(2)
  })
  it('rejects a stale actor and permits the new account to record the same mission',async()=>{
    rpc.mockResolvedValue({data:[{accepted:true}],error:null})
    expect(await recordFirstVerseMission('browse_home','member-a')).toBe(true)
    getSession.mockResolvedValue(identity('member-b'))
    expect(await recordFirstVerseMission('browse_home','member-a')).toBe(false)
    expect(await recordFirstVerseMission('browse_home','member-b')).toBe(true)
    expect(rpc).toHaveBeenCalledTimes(2)
  })
  it('deduplicates concurrent mission requests only',async()=>{
    rpc.mockResolvedValue({data:[{accepted:true}],error:null})
    const a=recordFirstVerseMission('browse_home','member-a')
    const b=recordFirstVerseMission('browse_home','member-a')
    expect(await b).toBe(false)
    expect(await a).toBe(true)
    expect(rpc).toHaveBeenCalledTimes(1)
  })
  it('rejects progress returned after a session switch',async()=>{
    getSession.mockResolvedValueOnce(identity('member-a')).mockResolvedValueOnce(identity('member-b'))
    rpc.mockResolvedValue({data:[{enrolled:true}],error:null})
    await expect(loadFirstVerseStatus('member-a')).rejects.toThrow('account changed')
  })
})
