import { createClient } from '@supabase/supabase-js'
import { configuredOwnerGate, ownerIdentityAllowed, ownerIPAllowed, trustedRequestIP, usedOwnerPassword } from './ownerSecurity.mjs'

const BACKEND_URL = 'https://lwasmvzsagowgmiqssph.supabase.co'
const BACKEND_PUBLISHABLE_KEY = 'sb_publishable_Zukw53JQ0R_rMuxxC1eeRg_28_QavNC'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const ADMIN_COOKIE = '__Host-fameverse-admin'
export const ADMIN_TOKEN_AGE = 60

// Unwired foundation only: do not grant navigation from this module until
// account-switch/late-cookie races and hosted session invalidation are resolved.
// Supabase verifies the signature remotely. These additional checks reject
// legacy tokens lacking a session_id and bound the mirrored credential's life.
export function adminClaims(token, now = Math.floor(Date.now() / 1000)) {
  if (typeof token !== 'string' || token.length > 4096 || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)) return null
  try {
    const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'))
    if (!claims || typeof claims !== 'object' || !UUID.test(claims.sub || '') || !UUID.test(claims.session_id || '') ||
        claims.session_id === '00000000-0000-0000-0000-000000000000' || !Number.isSafeInteger(claims.iat) ||
        !Number.isSafeInteger(claims.exp) || claims.iat > now ||
        claims.exp <= now || claims.exp <= claims.iat || now - claims.iat >= ADMIN_TOKEN_AGE) return null
    return claims
  } catch { return null }
}

export function readAdminCookie(raw) {
  if (typeof raw !== 'string' || raw.length > 8192) return null
  const values = raw.split(';').map(part => part.trim()).filter(part => part.startsWith(ADMIN_COOKIE + '='))
  return values.length === 1 ? values[0].slice(ADMIN_COOKIE.length + 1) : null
}

export function cookieValue(token, maxAge) {
  if (!Number.isInteger(maxAge) || maxAge < 0 || maxAge > ADMIN_TOKEN_AGE ||
      (maxAge === 0 ? token !== '' : !adminClaims(token))) return null
  if (maxAge > 0) {
    const now = Math.floor(Date.now() / 1000)
    const claims = adminClaims(token, now)
    if (!claims) return null
    maxAge = Math.min(maxAge, claims.exp - now, ADMIN_TOKEN_AGE - (now - claims.iat))
  }
  return `${ADMIN_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`
}

export function noStore(res) {
  res.setHeader('Cache-Control', 'private, no-store, max-age=0, must-revalidate')
  res.setHeader('Pragma', 'no-cache')
  res.setHeader('Expires', '0')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Robots-Tag', 'noindex, nofollow')
}

export function sameOrigin(req) {
  try {
    const origin = new URL(String(req.headers.origin || ''))
    return origin.protocol === 'https:' && origin.host === req.headers.host
  } catch { return false }
}

export async function verifyAdminToken(token, headers) {
  const gate = configuredOwnerGate()
  if (!gate || !ownerIPAllowed(gate, trustedRequestIP(headers))) return null
  const claims = adminClaims(token)
  if (!claims || !ownerIdentityAllowed(gate, claims.sub)) return null
  try {
    const client = createClient(BACKEND_URL, BACKEND_PUBLISHABLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    })
    // getUser verifies the JWT remotely. Actual hosted session-row and timeout
    // behavior still requires COO verification; decoded claims are not proof.
    const { data: auth, error } = await client.auth.getUser(token)
    if (error || !auth?.user?.id || !auth.user.email || !auth.user.email_confirmed_at ||
        !ownerIdentityAllowed(gate, auth.user.id) || !usedOwnerPassword(token, auth.user.id)) return null
    const { data: role, error: roleError } = await client.from('account_roles')
      .select('role').eq('user_id', auth.user.id).maybeSingle()
    if (roleError || role?.role !== 'owner') return null
    // Fail closed if the token expires while the network checks are running.
    if (!adminClaims(token)) return null
    return claims
  } catch { return null }
}

// These primitives do not resolve response ordering or account-switch races.
export async function issueVerifiedAdminCookie(token, headers) {
  return await verifyAdminToken(token, headers) ? cookieValue(token, ADMIN_TOKEN_AGE) : null
}
