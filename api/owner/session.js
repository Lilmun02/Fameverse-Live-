import { ADMIN_COOKIE, noStore, sameOrigin, verifyAdminToken } from '../../src/server/ownerAdminSession.mjs'

export default async function ownerSession(req, res) {
  noStore(res)
  if (req.method !== 'POST' || !sameOrigin(req)) return res.status(404).end()
  const token = /^Bearer ([A-Za-z0-9._-]+)$/.exec(req.headers.authorization || '')?.[1]
  const claims = await verifyAdminToken(token, req.headers)
  if (!claims) return res.status(404).end()
  // Only admission accepts a recently issued bearer. Continued navigation is
  // bounded by the signed password-event time and live Auth session on every GET.
  res.setHeader('Set-Cookie', `${ADMIN_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=300`)
  return res.status(200).json({authorized:true, sessionId:claims.session_id})
}
