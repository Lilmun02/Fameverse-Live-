import {describe,it,expect} from 'vitest'
import {inboxAlertsEnabled,saveInboxAlertsEnabled} from '../../src/services/inboxPreferences.js'
describe('Inbox notification preference',()=>{
 it('keeps separate accounts and persists opt out',()=>{
  const map=new Map();const storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)}
  expect(inboxAlertsEnabled('a',storage)).toBe(true)
  expect(saveInboxAlertsEnabled('a',false,storage)).toBe(true)
  expect(inboxAlertsEnabled('a',storage)).toBe(false)
  expect(inboxAlertsEnabled('b',storage)).toBe(true)
  expect(saveInboxAlertsEnabled('a',true,storage)).toBe(true)
 })
})
