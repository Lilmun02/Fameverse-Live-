import { fixtureAdmin, passwordToken } from '../fixtures/ownerPasswordToken.js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ rpc:vi.fn(), getUser:vi.fn(), role:vi.fn() }))
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    schema:() => ({rpc:async () => ({data:true,error:null})}),
      auth:{ getUser:mocks.getUser },
    from:() => ({ select:() => ({ eq:() => ({ maybeSingle:mocks.role }) }) }),
    rpc:mocks.rpc,
  }),
}))
import ownerConsole from '../../api/owner/console.js'

const target = 'abcdefab-1234-4567-89ab-abcdefabcdef'
const auditId = '99999999-9999-4999-8999-999999999999'
const key = '77777777-7777-4777-8777-777777777777'
const command = { action:'execute_action', operation:'approve_badge', targetId:target,
  reason:'Reviewed supporting creator evidence.', confirmed:true, idempotencyKey:key }
const receipt = { applied:true, recorded:true, auditId, idempotencyKey:key, operation:command.operation, targetId:target }
const request = body => ({ method:'POST', body, headers:{ origin:'https://fixture.example', host:'fixture.example',
  authorization:'Bearer ' + passwordToken(), 'x-vercel-forwarded-for':'203.0.113.8' } })
function response() {
  return { setHeader(){ return this }, status(code){ this.code=code; return this }, json(body){ this.body=body; return this } }
}
async function execute(body=command) {
  const res=response()
  await ownerConsole(request(body),res)
  return res
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubEnv('ADMIN_AUTH_USER_ID', fixtureAdmin)
  vi.stubEnv('OWNER_ALLOWED_IPS','203.0.113.8')
  vi.stubEnv('OWNER_AUTH_USER_ID','11111111-1111-4111-8111-111111111111')
  vi.stubEnv('FAMEVERSE_OWNER_COMMANDS_ENABLED','verified-v1')
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY','fixture-only-key')
  mocks.getUser.mockResolvedValue({ data:{ user:{ id:'11111111-1111-4111-8111-111111111111',
    email:'fixture@example.test', email_confirmed_at:'2026-11-01' } }, error:null })
  mocks.role.mockResolvedValue({ data:{ role:'owner' }, error:null })
})
afterEach(() => vi.unstubAllEnvs())

describe('owner command RPC receipt binding (mock RPC only)', () => {
  it.each([false,true])('accepts matching first or replay receipt (replayed=%s)', async replayed => {
    mocks.rpc.mockResolvedValue({ data:{...receipt,replayed}, error:null })
    const res=await execute()
    expect(res.code).toBe(200)
    expect(res.body).toMatchObject({authorized:true,...receipt,replayed})
    expect(mocks.rpc).toHaveBeenCalledTimes(1)
    expect(mocks.rpc).toHaveBeenCalledWith('owner_apply_control_v1',expect.objectContaining({
      p_operation:command.operation,p_target_id:target,p_idempotency_key:key,
    }))
  })
  it.each(['reject_badge','review_support'])('accepts a matching %s receipt', async operation => {
    mocks.rpc.mockResolvedValue({ data:{...receipt,operation}, error:null })
    const res=await execute({...command,operation})
    expect(res.code).toBe(200)
    expect(mocks.rpc).toHaveBeenCalledWith('owner_apply_control_v1',expect.objectContaining({p_operation:operation}))
  })
  it('accepts UUID echoes differing only in hexadecimal case, not operation case', async () => {
    mocks.rpc.mockResolvedValue({ data:{...receipt,targetId:target.toUpperCase()}, error:null })
    expect((await execute()).code).toBe(200)
    mocks.rpc.mockResolvedValue({ data:receipt, error:null })
    expect((await execute({...command,targetId:target.toUpperCase()})).code).toBe(200)
    mocks.rpc.mockResolvedValue({ data:{...receipt,operation:'APPROVE_BADGE'}, error:null })
    expect((await execute()).body.code).toBe('OWNER_COMMAND_UNCONFIRMED')
  })
  it.each([
    ['different command key',{idempotencyKey:auditId}], ['missing command key',{idempotencyKey:undefined}],
    ['different operation',{operation:'reject_badge'}], ['missing operation',{operation:undefined}],
    ['null operation',{operation:null}], ['nonstring operation',{operation:42}],
    ['padded operation',{operation:' approve_badge '}],
    ['different target',{targetId:'abcdefab-1234-4567-89ab-abcdefabcdee'}],
    ['missing target',{targetId:undefined}], ['null target',{targetId:null}],
    ['nonstring target',{targetId:42}], ['malformed target',{targetId:'not-a-uuid'}],
    ['padded target',{targetId:' '+target}],
  ])('treats %s as unconfirmed, not a rollback', async (_name, changed) => {
    mocks.rpc.mockResolvedValue({ data:{...receipt,...changed}, error:null })
    const res=await execute()
    expect(res.code).toBe(503)
    expect(res.body).toEqual({error:'Owner command was not confirmed as applied and audited.',code:'OWNER_COMMAND_UNCONFIRMED'})
    expect(mocks.rpc).toHaveBeenCalledTimes(1)
  })
  it('preserves unconfirmed semantics for RPC error and a rejected/unknown call, without retry', async () => {
    mocks.rpc.mockResolvedValueOnce({data:receipt,error:{message:'lost result'}})
      .mockRejectedValueOnce(new Error('connection lost'))
    const first=await execute(), second=await execute()
    expect(first.code).toBe(503)
    expect(first.body.code).toBe('OWNER_COMMAND_UNCONFIRMED')
    expect(second.code).toBe(503)
    expect(second.body).not.toHaveProperty('applied')
    expect(mocks.rpc).toHaveBeenCalledTimes(2)
    expect(mocks.rpc.mock.calls.map(([,args])=>args.p_idempotency_key)).toEqual([key,key])
  })
})
