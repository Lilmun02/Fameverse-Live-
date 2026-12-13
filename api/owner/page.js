import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { noStore, readAdminCookie, verifyAdminToken } from '../../src/server/ownerAdminSession.mjs'

// Keep denied documents indistinguishable from ordinary missing pages.
// Explicit text prevents mobile browsers treating an empty response as a file.
function documentError(req, res, status) {
  res.setHeader('Content-Type', 'text/plain; charset=utf-8')
  const message = status === 404 ? 'Not Found' : 'Service Unavailable'
  return res.status(status).end(req.method === 'HEAD' ? undefined : message)
}

export default async function ownerPage(req, res) {
  noStore(res)
  res.setHeader('Vary', 'Cookie')
  if (!['GET','HEAD'].includes(req.method)) return documentError(req, res, 404)
  const raw = req.headers.cookie
  const claims = await verifyAdminToken(readAdminCookie(raw), req.headers, 300)
  // The HttpOnly credential and the browser's current website session must
  // agree. A delayed admission response cannot set the browser binding.
  const bindings = typeof raw === 'string' ? raw.split(';').map(part => part.trim())
    .filter(part => part.startsWith('__Host-fv-site-session=')) : []
  if (!claims || bindings.length !== 1 || bindings[0] !== '__Host-fv-site-session=' + claims.session_id) {
    return documentError(req, res, 404)
  }
  try {
    const shell = await readFile(join(process.cwd(), 'dist', 'index.html'), 'utf8')
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    return res.status(200).end(req.method === 'HEAD' ? undefined : shell)
  } catch {
    return documentError(req, res, 503)
  }
}
