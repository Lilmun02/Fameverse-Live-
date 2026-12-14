import {beforeEach,describe,expect,it,vi} from 'vitest'
const {getSession,rpc}=vi.hoisted(()=>({getSession:vi.fn(),rpc:vi.fn()}))
vi.mock('../../src/services/supabase.js',()=>({supabase:{auth:{getSession},rpc}}))
import {FIRST_VERSE_MISSIONS,loadFirstVerseStatus} from '../../src/services/firstVerse.js'
const identity=id=>({data:{session:{user:{id}}},error:null})
const row={mission_version:2,enrolled:true,required_total:5,completed_required:1,completed_missions:['open_5_days'],badge_unlocked:false}
beforeEach(()=>{vi.resetAllMocks();getSession.mockResolvedValue(identity('member-a'));rpc.mockResolvedValue({data:[row],error:null})})
describe('First Verse activity account scope',()=>{
  it('loads only the versioned activity endpoint',async()=>{
    expect((await loadFirstVerseStatus('member-a')).completedRequired).toBe(1)
    expect(rpc).toHaveBeenCalledWith('get_first_verse_activity_status_v2')
  })
  it('rejects an account mismatch before requesting progress',async()=>{
    await expect(loadFirstVerseStatus('member-b')).rejects.toThrow('account changed')
    expect(rpc).not.toHaveBeenCalled()
  })
  it('rejects a result after a session switch',async()=>{
    getSession.mockResolvedValueOnce(identity('member-a')).mockResolvedValueOnce(identity('member-b'))
    await expect(loadFirstVerseStatus('member-a')).rejects.toThrow('account changed')
  })
  it('rejects missing activity infrastructure instead of falling back to old missions',async()=>{
    rpc.mockResolvedValue({data:null,error:Error('RPC unavailable')})
    await expect(loadFirstVerseStatus('member-a')).rejects.toThrow('RPC unavailable')
  })
})

it('keeps likes optional without breaking the V2 watch mission key',()=>{
  expect(FIRST_VERSE_MISSIONS.find(m=>m.key==='watch_5_likes_10')).toMatchObject({
    required:true,detail:'Watch a live for 5 minutes. Giving 10 likes is optional.',
  })
})
