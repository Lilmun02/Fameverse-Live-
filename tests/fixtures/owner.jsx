import React from 'react'
import { createRoot } from 'react-dom/client'
import WebOwnerCommandCenter from '../../src/components/web/WebOwnerCommandCenter.jsx'
import useOwnerAuthEpoch from '../../src/components/web/useOwnerAuthEpoch.js'

const params = new URLSearchParams(window.location.search)
const section = params.get('section') || ''
window.history.replaceState({}, '', '/owner' + (section ? '/' + section : ''))
const account = {
  session: params.has('signedout') ? null : { user: { id: '11111111-1111-4111-8111-111111111111' }, access_token: 'fixture.owner.token' },
  profile: params.has('signedout') ? null : { account_role: 'owner' },
}
const listeners = new Set()
const auth = { onAuthStateChange: listener => {
  listeners.add(listener)
  if (params.has('initial')) window.queueMicrotask(() => {
    if (listeners.has(listener)) listener('INITIAL_SESSION', account.session)
  })
  return { data: { subscription: { unsubscribe: () => listeners.delete(listener) } } }
} }
const root = createRoot(document.getElementById('root'))
function Fixture() {
  const ownerAuth = useOwnerAuthEpoch(auth, true)
  return <WebOwnerCommandCenter key={ownerAuth.epoch} account={account} authGeneration={ownerAuth.generation}/>
}
const render = () => root.render(
  <React.StrictMode><Fixture/></React.StrictMode>,
)
window.setOwnerTestToken = token => { account.session = { ...account.session, access_token: token }; render() }
window.setOwnerTestAccount = (session, profile) => { account.session = session; account.profile = profile; render() }
window.emitOwnerTestAuthEvent = (event, token, userId = '11111111-1111-4111-8111-111111111111') => {
  const session = token ? { user: { id: userId }, access_token: token } : null
  for (const listener of listeners) listener(event, session)
}
render()
