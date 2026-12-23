import { createHash } from 'node:crypto'

const MAX_BYTES = 50 * 1024 * 1024
const valid = row => row && typeof row.objectId === 'string' && row.objectId.length &&
  typeof row.version === 'string' && row.version.length > 0 && row.version.length <= 128 &&
  Number.isSafeInteger(row.size) && row.size > 0 && row.size <= MAX_BYTES

// Server-side adapter only. lookup resolves the active Story's Storage object
// using trusted metadata, and download must address that same object. Neither
// callback may use browser claims. record must recheck version and eligibility
// transactionally before persisting. No credential or transport is embedded.
export async function collectStoryProof(storyId,{lookup,download,record}) {
  const first = await lookup(storyId)
  if (!valid(first)) return false
  const snapshot = {objectId:first.objectId,version:first.version,size:first.size}
  const stream = await download(Object.freeze(snapshot))
  const hash = createHash('sha256')
  let bytes = 0
  for await (const chunk of stream) {
    if (!(chunk instanceof Uint8Array)) return false
    bytes += chunk.byteLength
    if (bytes > snapshot.size) return false
    hash.update(chunk)
  }
  if (bytes !== snapshot.size) return false
  const last = await lookup(storyId)
  if (!valid(last) || last.objectId !== snapshot.objectId ||
      last.version !== snapshot.version || last.size !== bytes) return false
  return record({storyId,objectId:snapshot.objectId,version:snapshot.version,bytes,sha256:hash.digest('hex')})
}
