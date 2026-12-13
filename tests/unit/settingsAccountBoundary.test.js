import {describe,expect,it} from 'vitest'
import { renderAccountProfile } from '../../src/components/profile/accountProfileBoundary.jsx'
const Fixture = () => null
const ProfileScreen = props => renderAccountProfile(Fixture, props)

// React reconciles these keyed children independently. Switching identities
// unmounts the entire account-bound Settings tree, including pending reads.
const renderFor = id => ProfileScreen({session:id ? {user:{id}} : null})
describe('profile and Settings identity boundary',()=>{
  it('remounts account-bound UI on owner to member and sign-out transitions',()=>{
    const owner=renderFor('owner-account')
    const member=renderFor('member-account')
    const signedOut=renderFor(null)
    expect(owner.type).toBe(member.type)
    expect(new Set([owner.key,member.key,signedOut.key]).size).toBe(3)
  })
  it('preserves the same account boundary on a session refresh',()=>{
    expect(ProfileScreen({session:{user:{id:'same-account'},access_token:'old'}}).key)
      .toBe(ProfileScreen({session:{user:{id:'same-account'},access_token:'new'}}).key)
  })
})
