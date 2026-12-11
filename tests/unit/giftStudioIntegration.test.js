import { describe, expect, it } from 'vitest'
import { createGiftDraft } from '../../src/components/web/gift-studio/giftStudioDraft.js'
import { createStudioActions } from '../../src/server/gift-studio/studioActions.mjs'
import { createGiftStudioGateway } from '../../src/components/web/gift-studio/giftStudioGateway.js'

const actor = '00000000-0000-4000-8000-000000000001'
const video = {objectKey:'video/one', mimeType:'video/mp4', byteLength:10, width:720, height:1280,
  audioTracks:1, durationMs:900, hasAlpha:false, playbackCompatible:true}
const thumbnail = {objectKey:'thumbnail/one', mimeType:'image/png', byteLength:10, width:720, height:1280}
const gift = createGiftDraft('snow', {name:'Snow', category:'Holiday', coinPrice:15, video, thumbnail})
const make = ({lookup=(_actor,key) => [video,thumbnail].find(a => a.objectKey === key), mode='private-qa'}={}) => {
  const written = []
  const actions = createStudioActions({
    mode,
    canManage: id => id === actor,
    records: {
      list: () => [],
      read: () => ({...gift, revision:2}),
      change: change => { written.push(change); return {...gift, revision:3} },
    },
    assets: {lookup, put: () => video, read: () => new Uint8Array([2,3])},
  })
  return {actions,written}
}
const response = (result, opts) => new Response(JSON.stringify(result), {
  headers:{'Content-Type':'application/json'}, ...opts,
})
describe('Gift Studio integration contract', () => {
  it('checks authenticated authority before doing any operation', async () => {
    const {actions,written} = make()
    await expect(actions(null, 'save', {actor, gift, expectedRevision:0})).rejects.toMatchObject({status:403})
    expect(written).toHaveLength(0)
  })
  it('publishes only the current saved revision with explicit confirmation', async () => {
    const {actions,written} = make()
    await expect(actions(actor, 'publish', {giftId:'snow', expectedRevision:2})).rejects.toMatchObject({status:400})
    await expect(actions(actor, 'publish', {giftId:'snow', expectedRevision:1, confirmed:true})).rejects.toMatchObject({status:409})
    expect(written).toHaveLength(0)
    await expect(actions(actor, 'publish', {giftId:'snow', expectedRevision:2, confirmed:true})).resolves.toMatchObject({revision:3})
    expect(written[0]).toMatchObject({actor, operation:'stage_qa', expectedRevision:2})
  })
  it('never accepts client media metadata as verification', async () => {
    const {actions,written} = make({lookup:() => null})
    await expect(actions(actor,'save',{gift,expectedRevision:0})).rejects.toMatchObject({status:400})
    await expect(actions(actor,'publish',{giftId:'snow',expectedRevision:2,confirmed:true})).rejects.toMatchObject({status:400})
    expect(written).toHaveLength(0)
  })
  it('does not manufacture a production publication adapter', () => {
    expect(() => make({mode:'production'})).toThrow()
  })
  it('ignores a late success from an expired workspace lease', async () => {
    let current = true
    let finish
    const gateway = createGiftStudioGateway({isCurrent:() => current, lock(){},
      fetcher:() => new Promise(resolve => {finish = resolve})})
    const request = gateway.list()
    current = false
    finish(response({contract:'gift-studio-v1',ok:true,result:[]}))
    await expect(request).rejects.toThrow(/locked|session/i)
  })
  it('rejects missing receipts and locks on verified authorization loss', async () => {
    let locks = 0
    const bad = createGiftStudioGateway({isCurrent:() => true,lock:() => {},
      fetcher:() => response({ok:true,result:[]})})
    await expect(bad.list()).rejects.toThrow(/confirmed/i)
    const locked = createGiftStudioGateway({isCurrent:() => true,lock:() => {locks++},
      fetcher:() => response({}, {status:403})})
    await expect(locked.list()).rejects.toThrow(/session/i)
    expect(locks).toBe(1)
  })
})
