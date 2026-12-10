const key=userId=>'fv-inbox-notifications:'+userId
export function inboxAlertsEnabled(userId,storage=globalThis.localStorage){
  if(!userId)return false
  try{return storage?.getItem(key(userId))!=='off'}catch{return false}
}
export function saveInboxAlertsEnabled(userId,enabled,storage=globalThis.localStorage){
  if(!userId||typeof enabled!=='boolean')throw Error('Invalid preference')
  storage.setItem(key(userId),enabled?'on':'off')
  return inboxAlertsEnabled(userId,storage)===enabled
}
