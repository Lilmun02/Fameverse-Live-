export async function ownerPilot(client, userId, action = 'status') {
  if (!['status', 'withdraw', 'reconcile'].includes(action)) throw Error('Invalid action')
  const { data, error } = await client.auth.getUser()
  if (error || !userId || data?.user?.id !== userId) throw Error('Account changed')
  const body = { action: 'owner_test_' + action }
  if (action === 'withdraw') Object.assign(body, { confirm: true, amount_cents: 100 })
  const result = await client.functions.invoke('stripe-us-payout', { body })
  if (result.error || !result.data) throw Error('Status unavailable')
  const value = result.data
  if (action === 'status') {
    if (value.enabled !== true || value.amount_cents !== 100) return 'hidden'
    if (value.phase === 'bank_paid') return 'paid'
    if (value.phase === 'transferred') return 'pending'
    if (value.phase !== 'ready') return 'review'
    if (value.bank_ready !== true) return 'bank'
    return value.funds_ready === true ? 'ready' : 'funds'
  }
  if (action === 'reconcile' && value.status === 'paid') return 'paid'
  if (value.status !== 'processing' || value.stage === 'reconciliation_required') return 'review'
  return 'pending'
}
