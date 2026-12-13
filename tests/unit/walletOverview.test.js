import {describe,expect,it} from 'vitest'
import {walletSummary} from '../../src/services/economy/walletSummary.js'
const funding={total_balance:1100,cash_backed_coins:100,promo_coins:1000}
describe('wallet funding presentation',()=>{
  it('does not label promotional coins as purchases or earnings',()=>{
    expect(walletSummary(funding,{withdrawable_cents:'25'},[])).toEqual({total:1100,purchased:100,earnings:25})
  })
  it('does not mislabel converted or unknown cash-backed funding',()=>{
    expect(walletSummary(funding,{withdrawable_cents:0},[{exchange_id:'x'}]).purchased).toBeNull()
    expect(walletSummary(funding,null,null)).toEqual({total:1100,purchased:null,earnings:null})
  })
  it('rejects unreconciled and malformed balances',()=>{
    expect(()=>walletSummary({...funding,total_balance:999},null,[])).toThrow()
    expect(()=>walletSummary({...funding,cash_backed_coins:null},null,[])).toThrow()
  })
})
