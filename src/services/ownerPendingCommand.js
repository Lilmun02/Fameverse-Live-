// Retain only the request UUID and a digest. Reasons, targets and credentials
// stay out of browser storage. Web Locks serialize competing tabs.
const prefix = 'fv.pending.command.v1.'
const lock = (name,work) => navigator.locks.request(name,work)

export async function rememberOwnerCommand(actorId,choice,proposedKey) {
  const command = [actorId,choice.operation,choice.targetId.toLowerCase(),choice.reason.trim()]
  const bytes = new TextEncoder().encode(JSON.stringify(command))
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))
  const storageKey = prefix + actorId + '.' + Array.from(hash,b=>b.toString(16).padStart(2,'0')).join('')
  return lock(storageKey,() => {
    const key = localStorage.getItem(storageKey) || proposedKey
    localStorage.setItem(storageKey,key)
    return {key,storageKey}
  })
}

export function forgetOwnerCommand(pending) {
  return lock(pending.storageKey,() => {
    if (localStorage.getItem(pending.storageKey) === pending.key) localStorage.removeItem(pending.storageKey)
  })
}

export function pendingOwnerCommands(actorId) {
  const actorPrefix = prefix + actorId + '.'
  return Object.keys(localStorage).filter(key=>key.startsWith(actorPrefix))
    .map(storageKey=>({storageKey,key:localStorage.getItem(storageKey)}))
}
