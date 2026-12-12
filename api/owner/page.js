import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { noStore, readAdminCookie, verifyAdminToken } from '../../src/server/ownerAdminSession.mjs'

export default async function ownerPage(req, res) {
  noStore(res)
  res.setHeader('Vary', 'Cookie')
  if (!['GET','HEAD'].includes(req.method)) return res.status(404).end()
  const raw = req.headers.cookie
  const claims = await verifyAdminToken(readAdminCookie(raw), req.headers, 300)
  // The HttpOnly credential and the browser's current website session must
  // agree. A delayed admission response cannot set the browser binding.
  const bindings = typeof raw === 'string' ? raw.split(';').map(part => part.trim())
    .filter(part => part.startsWith('__Host-fv-site-session=')) : []
  if (!claims || bindings.length !== 1 || bindings[0] !== '__Host-fv-site-session=' + claims.session_id) {
    return res.status(404).end()
  }
  try {
    const shell = await readFile(join(process.cwd(), 'dist', 'index.html'), 'utf8')
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    return res.status(200).end(req.method === 'HEAD' ? undefined : shell)
  } catch {
    return res.status(503).end()
  }
}
