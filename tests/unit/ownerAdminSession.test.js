import { fixtureAdmin } from '../fixtures/ownerPasswordToken.js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ active: vi.fn(), createClient: vi.fn(), getUser: vi.fn(), role: vi.fn() }))
vi.mock('@supabase/supabase-js', () => ({
  createClient: (...args) => {
    mocks.createClient(...args)
    return {
      schema:() => ({rpc:mocks.active}),
      auth: { getUser: mocks.getUser },
      from: () => ({ select: () => ({ eq: () => ({ maybeSingle: mocks.role }) }) }),
    }
  },
}))
import { ADMIN_COOKIE, adminClaims, cookieValue, issueVerifiedAdminCookie, noStore, readAdminCookie, sameOrigin, verifyAdminToken } from '../../src/server/ownerAdminSession.mjs'

import ownerPage from '../../api/owner/page.js'
import ownerSession from '../../api/owner/session.js'
vi.mock('node:fs/promises', () => ({readFile:async () => '<html>fixture</html>'}))

const OWNER = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'
const SESSION = '33333333-3333-4333-8333-333333333333'
const ip = { 'x-vercel-forwarded-for': '203.0.113.8' }
const now = () => Math.floor(Date.now() / 1000)
const jwt = (changes = {}) => {
  const data = { amr: [{method: 'password'}], sub: OWNER, session_id: SESSION, iat: now(), exp: now() + 3600, ...changes }
  return `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify(data)).toString('base64url')}.signature`
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-03T05:00:00.000Z'))
  vi.stubEnv('ADMIN_AUTH_USER_ID', fixtureAdmin)
  vi.stubEnv('OWNER_ALLOWED_IPS', '203.0.113.8')
  vi.stubEnv('OWNER_AUTH_USER_ID', OWNER)
  mocks.getUser.mockResolvedValue({ data: { user: { id: OWNER, email: 'owner@example.test', email_confirmed_at: '2026-11-01' } }, error: null })
  mocks.active.mockResolvedValue({data:true,error:null})
  mocks.role.mockResolvedValue({ data: { role: 'owner' }, error: null })
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs() })

describe('admin session foundation: strict claims and cookies', () => {
  it('requires a fresh, unexpired JWT with a non-nil UUID session and UUID subject', () => {
    expect(adminClaims(jwt())?.session_id).toBe(SESSION)
    for (const changes of [
      { session_id: undefined }, { session_id: 'bad' }, { session_id: '00000000-0000-0000-0000-000000000000' },
      { sub: 'bad' }, { iat: now() - 60 }, { iat: now() + 1 }, { exp: now() }, { exp: '9999999999' },
      { iat: undefined }, { exp: undefined }, { iat: now(), exp: now() },
    ]) expect(adminClaims(jwt(changes))).toBeNull()
    for (const invalid of [null, '', 'not-a-jwt', 'e30.e30.signature', 'a'.repeat(5000)]) expect(adminClaims(invalid)).toBeNull()
  })

  it('uses host-only secure HttpOnly SameSite cookie attributes and bounds its life', () => {
    const token = jwt()
    expect(cookieValue(token, 60)).toBe(`${ADMIN_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=60`)
    expect(cookieValue('', 0)).toBe(`${ADMIN_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`)
    for (const pair of [[token, 61], [token, -1], [token, 1.5], ['bad; Secure', 5], [token, 0], ['', 5]]) {
      expect(cookieValue(...pair)).toBeNull()
    }
  })

  it('limits the cookie to the remaining fresh token lifetime', () => {
    const token = jwt({ iat: now() - 50, exp: now() + 4 })
    expect(cookieValue(token, 60)).toMatch(/Max-Age=[1-4]$/)
  })

  it('rejects ambiguous duplicate cookies and never decodes attacker-controlled input', () => {
    const token = jwt()
    expect(readAdminCookie(`other=x; ${ADMIN_COOKIE}=${token}`)).toBe(token)
    expect(readAdminCookie(`${ADMIN_COOKIE}=${token}; ${ADMIN_COOKIE}=other`)).toBeNull()
    expect(readAdminCookie(`other=x; ${ADMIN_COOKIE}x=${token}`)).toBeNull()
    expect(readAdminCookie(null)).toBeNull()
    expect(readAdminCookie('x'.repeat(8193))).toBeNull()
  })

  it('accepts only matching HTTPS origin and sets non-cacheable response headers', () => {
    expect(sameOrigin({ headers: { origin: 'https://fameverse.app', host: 'fameverse.app' } })).toBe(true)
    for (const origin of ['http://fameverse.app', 'https://evil.example', '', 'invalid']) {
      expect(sameOrigin({ headers: { origin, host: 'fameverse.app' } })).toBe(false)
    }
    const headers = {}
    noStore({ setHeader: (name, value) => { headers[name] = value } })
    expect(headers['Cache-Control']).toContain('no-store')
    expect(headers.Pragma).toBe('no-cache')
    expect(headers['X-Content-Type-Options']).toBe('nosniff')
  })
})

describe('admin session foundation: authoritative server checks', () => {
  it('requires the configured owner, approved IP, remote user, confirmed email and owner role', async () => {
    const token = jwt()
    expect(await verifyAdminToken(token, ip)).toMatchObject({ sub: OWNER, session_id: SESSION })
    expect(mocks.getUser).toHaveBeenCalledWith(token)
    expect(mocks.role).toHaveBeenCalledOnce()
  })

  it('does not issue a cookie without the remote verification and authoritative owner role', async () => {
    const token = jwt()
    expect(await issueVerifiedAdminCookie(token, ip)).toContain(`${ADMIN_COOKIE}=${token};`)
    mocks.getUser.mockResolvedValueOnce({ data: { user: null }, error: { message: 'session not found' } })
    expect(await issueVerifiedAdminCookie(token, ip)).toBeNull()
    mocks.role.mockResolvedValueOnce({ data: { role: 'member' }, error: null })
    expect(await issueVerifiedAdminCookie(token, ip)).toBeNull()
  })

  it('fails closed before contacting Supabase for missing configuration, wrong IP or bad claims', async () => {
    for (const headers of [{}, { 'x-vercel-forwarded-for': '203.0.113.9' }, { 'x-vercel-forwarded-for': '203.0.113.8, 203.0.113.9' }]) {
      expect(await verifyAdminToken(jwt(), headers)).toBeNull()
    }
    expect(await verifyAdminToken(jwt({ sub: OTHER }), ip)).toBeNull()
    expect(await verifyAdminToken(jwt({ session_id: undefined }), ip)).toBeNull()
    vi.stubEnv('OWNER_AUTH_USER_ID', '')
    expect(await verifyAdminToken(jwt(), ip)).toBeNull()
    expect(mocks.createClient).not.toHaveBeenCalled()
  })

  it('fails closed for revoked sessions, unconfirmed email, different user and missing owner role', async () => {
    mocks.getUser.mockResolvedValueOnce({ data: { user: null }, error: { message: 'session not found' } })
    expect(await verifyAdminToken(jwt(), ip)).toBeNull()
    mocks.getUser.mockResolvedValueOnce({ data: { user: { id: OWNER, email: 'owner@example.test', email_confirmed_at: null } }, error: null })
    expect(await verifyAdminToken(jwt(), ip)).toBeNull()
    mocks.getUser.mockResolvedValueOnce({ data: { user: { id: OTHER, email: 'other@example.test', email_confirmed_at: '2026-11-01' } }, error: null })
    expect(await verifyAdminToken(jwt(), ip)).toBeNull()
    mocks.role.mockResolvedValueOnce({ data: { role: 'member' }, error: null })
    expect(await verifyAdminToken(jwt(), ip)).toBeNull()
    mocks.role.mockResolvedValueOnce({ data: null, error: { message: 'unavailable' } })
    expect(await verifyAdminToken(jwt(), ip)).toBeNull()
  })

  it('fails closed on provider errors and if freshness expires while waiting for the backend', async () => {
    mocks.getUser.mockRejectedValueOnce(new Error('offline'))
    expect(await verifyAdminToken(jwt(), ip)).toBeNull()
    const token = jwt({ iat: now() - 59 })
    mocks.role.mockImplementationOnce(async () => {
      vi.advanceTimersByTime(2000)
      return { data: { role: 'owner' }, error: null }
    })
    expect(await verifyAdminToken(token, ip)).toBeNull()
  })
})

const requestHeaders = { ...ip, host:'fixture.test', origin:'https://fixture.test' }
function response() {
  return { headers:{}, setHeader(name,value){ this.headers[name]=value },
    status(code){ this.code=code;return this }, end(value){ this.value=value;return this },
    json(value){ this.value=value;return this } }
}
async function loadPage(raw, headers={}) {
  const result=response()
  await ownerPage({method:'GET',headers:{...requestHeaders,cookie:raw,...headers}},result)
  return result
}
const boundCookie=(token,binding=SESSION)=>ADMIN_COOKIE+'='+token+'; __Host-fv-site-session='+binding

describe('protected owner document and password continuation',()=>{
  it.each([OWNER,fixtureAdmin])('admits %s and verifies the session again on reload',async id=>{
    const token=jwt({sub:id})
    mocks.getUser.mockResolvedValue({data:{user:{id,email:'fixture@example.test',email_confirmed_at:'confirmed'}}})
    const result=response()
    await ownerSession({method:'POST',headers:{...requestHeaders,authorization:'Bearer '+token}},result)
    expect(result.value).toEqual({authorized:true,sessionId:SESSION})
    expect(result.headers['Set-Cookie']).toContain('HttpOnly; Secure; SameSite=Strict')
    for(let n=0;n<2;n++){
      const page=await loadPage(boundCookie(token))
      expect(page.code).toBe(200)
      expect(page.value).toBe('<html>fixture</html>')
      expect(page.headers['Cache-Control']).toContain('private, no-store')
    }
    expect(mocks.active).toHaveBeenCalledTimes(3)
  })
  it('returns 404 without HTML for missing, wrong-account, stale, off-IP and switched sessions',async()=>{
    for(const raw of [undefined,boundCookie(jwt({sub:OTHER})),boundCookie(jwt({iat:now()-301})),
      boundCookie(jwt(),OTHER),ADMIN_COOKIE+'='+jwt(),boundCookie(jwt())+'; __Host-fv-site-session='+OTHER]){
      const result=await loadPage(raw)
      expect(result.code).toBe(404)
      expect(result.value).toBe('Not Found')
      expect(result.headers['Content-Type']).toBe('text/plain; charset=utf-8')
      expect(result.headers['Cache-Control']).toContain('private, no-store')
    }
    expect((await loadPage(boundCookie(jwt()),{'x-vercel-forwarded-for':'203.0.113.9'})).code).toBe(404)
    mocks.role.mockResolvedValue({data:{role:'admin'}})
    expect((await loadPage(boundCookie(jwt()))).code).toBe(404)
  })
  it('returns 404 if the authenticated session was revoked or the migration is missing',async()=>{
    mocks.active.mockResolvedValueOnce({data:false}).mockResolvedValueOnce({error:'unavailable'})
    expect((await loadPage(boundCookie(jwt()))).code).toBe(404)
    expect((await loadPage(boundCookie(jwt()))).code).toBe(404)
  })
  it('returns a browser-readable generic 404 on denied navigation, with no body for HEAD',async()=>{
    for(const method of ['GET','HEAD','POST']){
      const result=response()
      await ownerPage({method,headers:requestHeaders},result)
      expect(result.code).toBe(404)
      expect(result.headers['Content-Type']).toBe('text/plain; charset=utf-8')
      expect(result.value).toBe(method==='HEAD' ? undefined : 'Not Found')
      expect(result.headers['Cache-Control']).toContain('private, no-store')
    }
  })
  it('denies cross-origin admission without setting a cookie',async()=>{
    const result=response()
    await ownerSession({method:'POST',headers:{...requestHeaders,origin:'https://other.test',authorization:'Bearer '+jwt()}},result)
    expect(result.code).toBe(404)
    expect(result.headers['Set-Cookie']).toBeUndefined()
  })
})
