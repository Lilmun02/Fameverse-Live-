import { isIP } from 'node:net'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Fail closed without both one configured IP and two distinct CEO Auth UUIDs.
// Neither request parameters nor the browser can select either value.
export function configuredOwnerGate(env = process.env) {
  const allowedIP = String(env.OWNER_ALLOWED_IPS || '').trim()
  const ownerUserId = String(env.OWNER_AUTH_USER_ID || '').trim().toLowerCase()
  const adminUserId = String(env.ADMIN_AUTH_USER_ID || '').trim().toLowerCase()
  const ownerUserIds = [ownerUserId, adminUserId]
  if (!isIP(allowedIP) || !ownerUserIds.every(id => UUID.test(id)) || ownerUserId === adminUserId) return null
  return { allowedIPs: [allowedIP], ownerUserIds }
}

export function trustedRequestIP(headers) {
  // Vercel documents this header as its forwarded client IP. Reject an
  // ambiguous chain, missing header or malformed IP instead of guessing.
  const value = headers?.['x-vercel-forwarded-for']
  if (typeof value !== 'string' || value.includes(',')) return null
  const ip = value.trim()
  return isIP(ip) ? ip : null
}

export function ownerIPAllowed(gate, requestIP) {
  return Boolean(gate && requestIP && gate.allowedIPs.includes(requestIP))
}

export function ownerIdentityAllowed(gate, userId) {
  return Boolean(gate && typeof userId === 'string' && UUID.test(userId) &&
    gate.ownerUserIds.includes(userId.toLowerCase()))
}

// Call only after Supabase Auth has verified this exact bearer token.
export function usedOwnerPassword(token, userId) {
  try {
    const parts = token.split('.')
    if (parts.length !== 3) return false
    const claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'))
    return claims.sub === userId && Array.isArray(claims.amr) &&
      claims.amr.some(entry => entry?.method === 'password')
  } catch { return false }
}
