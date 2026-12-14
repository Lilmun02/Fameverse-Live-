import {beforeEach,describe,expect,it,vi} from 'vitest'
const {getUser,maybeSingle,eq}=vi.hoisted(()=>({getUser:vi.fn(),maybeSingle:vi.fn(),eq:vi.fn()}))
vi.mock('../../src/services/supabase.js',()=>({supabase:{auth:{getUser},from:()=>({select:()=>({eq})})}}))
import {loadSettingsBalance} from '../../src/services/economy/settingsBalance.js'
const auth=id=>({data:{user:{id}},error:null})
beforeEach(()=>{vi.resetAllMocks();getUser.mockResolvedValue(auth('a'));eq.mockReturnValue({maybeSingle});maybeSingle.mockResolvedValue({data:{user_id:'a',balance:100},error:null})})
describe('Settings balance account scope',()=>{
  it('reads a verified account balance',async()=>{expect(await loadSettingsBalance('a')).toBe(100);expect(eq).toHaveBeenCalledWith('user_id','a')})
  it('rejects stale accounts before reading a wallet',async()=>{await expect(loadSettingsBalance('b')).rejects.toThrow('Account changed');expect(maybeSingle).not.toHaveBeenCalled()})
  it('rejects a balance returned after an account switch',async()=>{getUser.mockResolvedValueOnce(auth('a')).mockResolvedValueOnce(auth('b'));await expect(loadSettingsBalance('a')).rejects.toThrow('Account changed')})
  it('does not display missing, foreign, fractional or negative balances as zero',async()=>{
    for(const data of [null,{user_id:'b',balance:100},{user_id:'a',balance:null},{user_id:'a',balance:-10},{user_id:'a',balance:1.5}]){
      maybeSingle.mockResolvedValue({data,error:null});await expect(loadSettingsBalance('a')).rejects.toThrow('Balance unavailable')
    }
  })
})
