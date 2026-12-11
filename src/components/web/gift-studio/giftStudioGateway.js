const path = '/api/owner/gift-studio'
const contract = 'gift-studio-v1'
const mediaTypes = new Set(['video/mp4','video/webm','image/png','image/jpeg','image/webp',
  'audio/mpeg','audio/mp4','audio/aac','audio/wav'])

export function createGiftStudioGateway({isCurrent, lock, fetcher = fetch}) {
  let closed = false
  const pending = new Set()
  const previews = new Set()
  const releasePreview = url => {
    if (previews.delete(url)) URL.revokeObjectURL(url)
  }
  const dispose = () => {
    closed = true
    for (const controller of pending) controller.abort()
    for (const url of previews) releasePreview(url)
  }
  const check = () => {
    if (closed || !isCurrent()) throw new Error('The Gift Studio session is locked.')
  }
  async function send(operation, args = {}) {
    check()
    const controller = new AbortController()
    pending.add(controller)
    const timeout = setTimeout(() => controller.abort(), 35_000)
    try {
      const upload = operation === 'upload'
      const body = upload ? new FormData() : JSON.stringify({operation, ...args})
      if (upload) {
        body.append('operation', operation)
        body.append('giftId', args.giftId)
        body.append('kind', args.kind)
        body.append('file', args.file)
      }
      const res = await fetcher(path, {
        method:'POST', credentials:'same-origin', cache:'no-store', redirect:'error',
        headers:upload ? undefined : {'Content-Type':'application/json'},
        signal:controller.signal, body,
      })
      check()
      if (res.status === 401 || res.status === 403) {
        dispose()
        lock()
        throw new Error('The Gift Studio session is locked.')
      }
      const mime = (res.headers.get('content-type') || '').split(';')[0]
      if (operation === 'preview' && res.ok && mediaTypes.has(mime)) {
        const bytes = await res.blob()
        check()
        const url = URL.createObjectURL(bytes)
        previews.add(url)
        return {url}
      }
      const receipt = mime === 'application/json' ? await res.json() : null
      check()
      if (receipt?.contract !== contract || !res.ok || receipt.ok !== true || !Object.hasOwn(receipt, 'result')) {
        const conflict = res.status === 409 ? 'This draft changed. Reload before trying again.' : null
        throw new Error(conflict || (receipt?.contract === contract && typeof receipt.error === 'string'
          ? receipt.error : 'The server has not confirmed this Gift Studio result.'))
      }
      return receipt.result
    } finally {
      clearTimeout(timeout)
      pending.delete(controller)
    }
  }
  return {
    publicationLabel:'private QA',
    list:() => send('list'),
    save:gift => {
      const {revision, ...fields} = gift
      return send('save', {gift:fields, expectedRevision:revision ?? 0})
    },
    upload: args => send('upload', args),
    preview: args => send('preview', args),
    revisions: giftId => send('revisions', {giftId}),
    recover: args => send('recover', args),
    publish: args => send('publish', args),
    releasePreview,
    dispose,
  }
}
