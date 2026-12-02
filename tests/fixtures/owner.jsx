import React from 'react'
import { createRoot } from 'react-dom/client'
import WebOwnerCommandCenter from '../../src/components/web/WebOwnerCommandCenter.jsx'
import useOwnerAuthEpoch from '../../src/components/web/useOwnerAuthEpoch.js'

const section = new URLSearchParams(window.location.search).get('section') || ''
window.history.replaceState({}, '', '/owner' + (section ? '/' + section : ''))
const account = {
  session: { user: { id: '11111111-1111-4111-8111-111111111111' }, access_token: 'fixture.owner.token' },
  profile: { account_role: 'owner' },
}
const listeners = new Set()
const auth = { onAuthStateChange: listener => {
  listeners.add(listener)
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
window.emitOwnerTestAuthEvent = event => { for (const listener of listeners) listener(event, null) }
render()
