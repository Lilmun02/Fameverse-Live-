import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createGiftDraft } from '../../src/components/web/gift-studio/giftStudioDraft.js'
import { openRehearsal, second, unrelated } from '../fixtures/gift-studio-live/rehearsal.mjs'

test('isolated Studio transport saves, verifies bytes, trims/mixes, stages a schedule, and preserves history', async () => {
  const {db,request,close,setActor,sample} = await openRehearsal()
  try {
    const call = async (operation,args,status=200) => {
      const res = await request(operation,args)
      const json = await res.json()
      assert.equal(res.status,status,JSON.stringify(json))
      return json.result
    }
    const gift = createGiftDraft('winter',{name:'Winter',coinPrice:100,category:'Holiday',enabled:true})
    assert.equal((await call('save',{gift,expectedRevision:0})).revision,1)
    const bad = new File([Buffer.from('not a movie')],'bad.mp4',{type:'video/mp4'})
    await call('upload',{giftId:gift.id,kind:'video',file:bad},400)
    for (const kind of ['video','thumbnail','audio']) {
      const {name,mimeType,buffer} = await sample(kind)
      gift[kind] = await call('upload',{giftId:gift.id,kind,file:new File([buffer],name,{type:mimeType})})
      assert.equal(gift[kind].byteLength,buffer.length)
    }
    setActor(unrelated)
    const media = {giftId:gift.id,kind:'video',objectKey:gift.video.objectKey}
    await call('preview',media,403)
    await call('list',{},403)
    setActor(second)
    const res = await request('preview',media)
    assert.equal(res.status,200)
    assert.equal(res.headers.get('cache-control'),'private, no-store, max-age=0')
    assert.deepEqual(Buffer.from(await res.arrayBuffer()),(await sample('video')).buffer)
    Object.assign(gift,{durationMode:'trim',durationMs:600,availableFrom:new Date(Date.now()+86_400_000).toISOString()})
    assert.equal((await call('save',{gift,expectedRevision:1})).revision,2)
    await call('publish',{giftId:gift.id,expectedRevision:2},400)
    assert.equal((await call('publish',{giftId:gift.id,expectedRevision:2,confirmed:true})).revision,3)
    const active = () => db.query('select * from gift_studio_private.read_active_qa($1)',[second])
    assert.equal((await active()).rows.length,0)
    gift.availableFrom = null
    gift.video.durationMs = 3 // Must not alter trusted measurements.
    const edited = await call('save',{gift,expectedRevision:3})
    assert.equal(edited.video.durationMs,1000)
    assert.equal((await active()).rows.length,0)
    await call('publish',{giftId:gift.id,expectedRevision:4,confirmed:true})
    const [published] = (await active()).rows
    assert.equal(published.payload.durationMs,600)
    assert.ok(Math.abs(published.render.durationMs-600) <= 80)
    assert.equal(published.render.audioTracks,1)
    assert.notEqual(published.render.objectKey,gift.video.objectKey)
    const restored = await call('recover',{giftId:gift.id,revisionId:1,expectedRevision:5})
    assert.equal(restored.revision,6)
    assert.equal(restored.video,null)
    assert.equal((await active()).rows[0].render.objectKey,published.render.objectKey)
    assert.deepEqual((await call('revisions',{giftId:gift.id})).map(r => r.operation),
      ['rollback','stage_qa','save','stage_qa','save','save'])
    await call('save',{gift,expectedRevision:5},409)
    const archived = {...gift,enabled:false,archived:true}
    await call('save',{gift:archived,expectedRevision:6})
    assert.equal((await active()).rows.length,1)
    await call('publish',{giftId:gift.id,expectedRevision:7,confirmed:true})
    assert.equal((await active()).rows.length,0)
  } finally {await close()}
})
