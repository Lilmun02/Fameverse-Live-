import {describe,it,expect} from 'vitest'
import {parseWithdrawalCents,withdrawalQuote} from '../../src/services/economy/withdrawalQuote.js'
const summary={minimum:2500,available:5000,verified:true}
const gate={requests_enabled:true,bank_ready:true,platform_covers_fees:true}
describe('Standard withdrawal request quote',()=>{
  it('uses exact cents and rejects fractions, scientific notation and negative values',()=>{
    expect(parseWithdrawalCents('25.01')).toBe(2501)
    for(const x of ['25.001','1e3','-25','25.',''])expect(parseWithdrawalCents(x)).toBeNull()
  })
  it('enforces the minimum and cleared earnings',()=>{
    expect(withdrawalQuote('24.99',summary,gate).error).toBeTruthy()
    expect(withdrawalQuote('50.01',summary,gate).error).toBeTruthy()
    expect(withdrawalQuote('25.01',summary,gate)).toEqual({amountCents:2501,feeCents:0,receiveCents:2501})
  })
  it('fails closed without explicit release, bank verification or fee terms',()=>{
    for(const g of [null,{...gate,requests_enabled:false},{...gate,bank_ready:false},{...gate,platform_covers_fees:false}])expect(withdrawalQuote('25',summary,g).error).toBeTruthy()
    expect(withdrawalQuote('25',{...summary,verified:false},gate).error).toBeTruthy()
  })
})
