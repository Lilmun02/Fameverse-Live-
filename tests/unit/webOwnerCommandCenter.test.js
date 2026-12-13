import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { configuredOwnerGate, trustedRequestIP, ownerIPAllowed, ownerIdentityAllowed } from '../../src/server/ownerSecurity.mjs'

const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8')
const api = read('api/owner/control.js')
const page = read('src/components/web/WebOwnerCommandCenter.jsx')
const routes = JSON.parse(read('vercel.json'))

describe('Exact owner account + one-IP security', () => {
  it('fails closed without one valid configured IP and exact owner UUID', () => {
    const identity = '11111111-1111-4111-8111-111111111111'
    const second = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
    expect(configuredOwnerGate({})).toBeNull()
    expect(configuredOwnerGate({OWNER_ALLOWED_IPS:'203.0.113.6'})).toBeNull()
    expect(configuredOwnerGate({OWNER_ALLOWED_IPS:'203.0.113.6',OWNER_AUTH_USER_ID:'invalid'})).toBeNull()
    expect(configuredOwnerGate({OWNER_ALLOWED_IPS:'*',OWNER_AUTH_USER_ID:identity,ADMIN_AUTH_USER_ID:second})).toBeNull()
    expect(configuredOwnerGate({OWNER_ALLOWED_IPS:'203.0.113.6,203.0.113.7',OWNER_AUTH_USER_ID:identity,ADMIN_AUTH_USER_ID:second})).toBeNull()
    for (const malformed of ['203.0.113.6,', ',203.0.113.6', '203.0.113.6,,']) {
      expect(configuredOwnerGate({OWNER_ALLOWED_IPS:malformed,OWNER_AUTH_USER_ID:identity,ADMIN_AUTH_USER_ID:second})).toBeNull()
    }
    const gate = configuredOwnerGate({OWNER_ALLOWED_IPS:'203.0.113.6',OWNER_AUTH_USER_ID:identity,ADMIN_AUTH_USER_ID:second})
    expect(gate).toEqual({allowedIPs:['203.0.113.6'],ownerUserIds:[identity,second]})
    for (const invalid of [identity, '', 'invalid', second + ',' + identity]) {
      expect(configuredOwnerGate({OWNER_ALLOWED_IPS:'203.0.113.6',OWNER_AUTH_USER_ID:identity,ADMIN_AUTH_USER_ID:invalid})).toBeNull()
    }
    expect(ownerIdentityAllowed(gate,second)).toBe(true)
    expect(ownerIPAllowed(gate,'203.0.113.7')).toBe(false)
    expect(ownerIdentityAllowed(gate,identity)).toBe(true)
    expect(ownerIdentityAllowed(gate,'22222222-2222-4222-8222-222222222222')).toBe(false)
  })
  it('checks only the Vercel-injected IP and rejects malformed or chained values', () => {
    expect(trustedRequestIP({'x-vercel-forwarded-for':'203.0.113.6'})).toBe('203.0.113.6')
    expect(trustedRequestIP({'x-forwarded-for':'203.0.113.6'})).toBeNull()
    expect(trustedRequestIP({'x-vercel-forwarded-for':'203.0.113.6, 192.0.2.1'})).toBeNull()
    expect(trustedRequestIP({})).toBeNull()
  })
  it('requires verified account and owner role after the IP check', () => {
    expect(api).toContain('ownerIPAllowed(gate, trustedRequestIP(req.headers))')
    expect(api).toContain('client.auth.getUser(token)')
    expect(api).toContain('auth.user.email_confirmed_at')
    expect(api).toContain("role?.role !== 'owner'")
    expect(api).toContain("client.rpc('get_owner_finance_control_summary')")
    expect(api).not.toContain('OWNER_EMAIL_OTP_ENABLED')
    expect(api).not.toContain('verifyOtp')
    expect(api).not.toContain('SERVICE_ROLE')
  })
  it('offers the existing password continuation and public home from a locked dashboard', () => {
    expect(page).toContain('href="/?continue=admin"')
    expect(page).toContain('re-enter your Fameverse password')
    expect(page).toContain('href="/">Return to Fameverse')
    expect(page).toContain("current.state !== 'checking' && current.state !== 'network'")
    expect(page).toContain('const LOCK_INTERVAL = 5 * 60 * 1000')
  })
  it('automatically opens a read-only overview after owner login, without extra verification', () => {
    expect(routes.rewrites).toContainEqual({source:'/owner',destination:'/api/owner/page'})
    expect(page).toContain("fetch('/api/owner/control'")
    expect(page).toContain("credentials: 'same-origin'")
    expect(page).toContain('Authorization: `Bearer ${token}`')
    expect(page).toContain("body: JSON.stringify({ action: 'access' })")
    expect(page).toContain("data?.code === 'NETWORK_DENIED'")
    expect(page).toContain('Network blocked')
    expect(page).not.toContain('supabase.auth.signInWithOtp')
    expect(page).not.toContain('verifyOtp')
    expect(page).not.toContain('Send six-digit email code')
  })
})
