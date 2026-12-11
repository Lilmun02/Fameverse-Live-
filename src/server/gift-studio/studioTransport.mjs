import { STUDIO_CONTRACT } from './studioActions.mjs'
import { MAX_ASSET_BYTES } from './studioWorkerMedia.mjs'

const protect = {
  'Cache-Control':'private, no-store, max-age=0',
  'X-Content-Type-Options':'nosniff',
  'X-Robots-Tag':'noindex, nofollow',
}
const json = (status, body) => Response.json({contract:STUDIO_CONTRACT,...body},{status,headers:protect})
async function boundedBody(request, limit) {
  const declared = Number(request.headers.get('content-length'))
  if (declared > limit) return null
  const reader = request.body?.getReader()
  if (!reader) return null
  let total = 0
  const parts = []
  while (true) {
    const {value,done} = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > limit) {await reader.cancel(); return null}
    parts.push(value)
  }
  return new Response(new Blob(parts), {headers:{'Content-Type':request.headers.get('content-type') || ''}})
}

// Host supplies Codex's approved request verifier (including origin, session
// and owner scope). This is a factory, not an independently reachable route.
export function createStudioTransport({verifyOwnerRequest, action}) {
  return async request => {
    if (request.method !== 'POST') return json(405,{ok:false,error:'POST required.'})
    try {
      const actor = await verifyOwnerRequest(request)
      if (!actor) return json(403,{ok:false,error:'Gift Studio access denied.'})
      const mime = request.headers.get('content-type') || ''
      const multipart = mime.startsWith('multipart/form-data;')
      if (!multipart && mime.split(';')[0] !== 'application/json') return json(415,{ok:false,error:'Unsupported request.'})
      const body = await boundedBody(request,multipart ? MAX_ASSET_BYTES + 8192 : 65_536)
      if (!body) return json(413,{ok:false,error:'The request exceeds the size limit.'})
      let fields
      try {fields = multipart ? Object.fromEntries(await body.formData()) : await body.json()}
      catch {return json(400,{ok:false,error:'Invalid Gift Studio request.'})}
      if (!fields || Array.isArray(fields) || typeof fields !== 'object' ||
          multipart !== (fields.operation === 'upload')) return json(400,{ok:false,error:'Invalid Gift Studio operation.'})
      const result = await action(actor,fields.operation,fields)
      if (fields.operation === 'preview') {
        return new Response(result.bytes,{headers:{...protect,'Content-Type':result.mimeType}})
      }
      return json(200,{ok:true,result})
    } catch (error) {
      if ([400,403,404,409].includes(error.status)) return json(error.status,{ok:false,error:error.message})
      return json(503,{ok:false,error:'The server could not confirm the Gift Studio result.'})
    }
  }
}
