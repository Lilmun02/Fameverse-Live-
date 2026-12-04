import {describe,it,expect} from 'vitest'
import {nextResetUtc,remainingTime} from '../../src/components/discover/fameboardClock.js'
describe('backend UTC calendar resets',()=>{
 it.each([
  ['24h','2026-12-31T23:59:59.600Z','2027-01-01T00:00:00.000Z','00:00:01'],
  ['7d','2026-12-05T23:59:59.600Z','2026-12-06T00:00:00.000Z','00:00:01'],
  ['7d','2026-12-06T00:00:00.000Z','2026-12-13T00:00:00.000Z','7d 00:00:00'],
  ['24h','2028-02-28T19:00:00-05:00','2028-03-01T00:00:00.000Z','1d 00:00:00']
 ])('%s at %s', (period,when,until,remaining)=>{
   const now=Date.parse(when),end=nextResetUtc(period,now)
   expect(new Date(end).toISOString()).toBe(until)
   expect(remainingTime(end,now)).toBe(remaining)
 })
})
