import { it } from 'vitest'
import assert from 'node:assert/strict'
import { ownerPilot } from '../../src/services/economy/ownerPilot.mjs'

function clientFor(value) {
  const calls = []
  return { calls, auth: { getUser: async () => ({data:{user:{id:'owner'}}}) },
    functions: { invoke: async (name, {body}) => {
      assert.equal(name, 'stripe-us-payout')
      calls.push(body)
      return {data:value}
    } } }
}

it('rejects a changed account before contacting the payout function', async () => {
  const client = clientFor({})
  await assert.rejects(ownerPilot(client, 'other', 'withdraw'))
  assert.equal(client.calls.length, 0)
})

it('requires explicit pilot eligibility, bank and funding readiness', async () => {
  const ok = {enabled:true, amount_cents:100, phase:'ready', funds_ready:true, bank_ready:true}
  for (const [patch, expected] of [[{},'ready'],[{enabled:false},'hidden'],[{amount_cents:2500},'hidden'],
    [{funds_ready:false},'funds'],[{bank_ready:false},'bank'],[{phase:'reserved'},'review'],
    [{phase:'transferred'},'pending'],[{phase:'bank_paid'},'paid']]) {
    const client = clientFor({...ok,...patch})
    assert.equal(await ownerPilot(client,'owner'), expected)
    assert.deepEqual(client.calls,[{action:'owner_test_status'}])
  }
})

it('submits exactly one dollar and never retries an uncertain response', async () => {
  const client = clientFor({status:'processing',stage:'reconciliation_required'})
  assert.equal(await ownerPilot(client,'owner','withdraw'),'review')
  assert.deepEqual(client.calls,[{action:'owner_test_withdraw',confirm:true,amount_cents:100}])
  const paid = clientFor({status:'paid'})
  assert.equal(await ownerPilot(paid,'owner','reconcile'),'paid')
  assert.deepEqual(paid.calls,[{action:'owner_test_reconcile'}])
})
