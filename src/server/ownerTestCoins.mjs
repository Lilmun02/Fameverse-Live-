import { ownerIdentityAllowed } from './ownerSecurity.mjs'
import { isConfirmedOwnerReceipt, isOwnerUuid } from '../services/ownerCommandReceipt.js'

export const testCoinGrantsEnabled = () =>
  process.env.FAMEVERSE_OWNER_TEST_COINS_ENABLED === 'audited-v1' &&
  Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY)

export async function issueOwnerTestCoins(server, gate, actorId, body) {
  const reason = typeof body.reason === 'string' ? body.reason.trim() : ''
  if (!ownerIdentityAllowed(gate, actorId) || !ownerIdentityAllowed(gate, body.targetId)) {
    return [403,{error:'An authorized CEO account is required.'}]
  }
  if (body.confirmed !== true || !isOwnerUuid(body.idempotencyKey) ||
      !Number.isInteger(body.amount) || body.amount < 1 || body.amount > 1000000 ||
      reason.length < 12 || reason.length > 600) {
    return [400,{error:'A valid amount, reason, command ID and confirmation are required.'}]
  }
  try {
    const {data,error} = await server.rpc('owner_issue_test_coins_v1',{
      p_actor:actorId,p_recipient:body.targetId,p_key:body.idempotencyKey,p_amount:body.amount,p_reason:reason,
    })
    if (!error && isConfirmedOwnerReceipt(data,body) && data.actorId === actorId &&
        data.idempotencyKey === body.idempotencyKey && data.amount === body.amount) {
      return [200,{authorized:true,...data}]
    }
  } catch { /* The transaction may have committed before the response was lost. */ }
  return [503,{error:'Grant outcome unconfirmed.',code:'OWNER_COMMAND_UNCONFIRMED'}]
}
