import { isIP } from 'node:net'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Fail closed without both one configured IP and one exact Auth user UUID.
// Neither request parameters nor the browser can select either value.
export function configuredOwnerGate(env = process.env) {
  const allowedIP = String(env.OWNER_ALLOWED_IPS || '').trim()
  const ownerUserId = String(env.OWNER_AUTH_USER_ID || '').trim().toLowerCase()
  if (isIP(allowedIP) === 0 || !UUID.test(ownerUserId)) return null
  return { allowedIPs: [allowedIP], ownerUserId }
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
    userId.toLowerCase() === gate.ownerUserId)
}
