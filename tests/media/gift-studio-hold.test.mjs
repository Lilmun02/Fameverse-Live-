import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import test from 'node:test'
import {createGiftDraft} from '../../src/components/web/gift-studio/giftStudioDraft.js'
import {createStudioActions} from '../../src/server/gift-studio/studioActions.mjs'
import {makeLocalPrivateAssets} from '../../src/server/gift-studio/studioWorkerMedia.mjs'

test('a five-second gift gets one held second and silent tail, using the same QA render', async () => {
  const root = await mkdtemp(join(tmpdir(),'gift-hold-'))
  const run = (...args) => execFileSync('ffmpeg',['-nostdin','-v','error',...args],{timeout:15_000})
  const source = join(root,'source.mp4')
  const thumb = join(root,'thumb.png')
  const output = join(root,'normalized.mp4')
  try {
    run('-f','lavfi','-i','color=red:s=64x96:r=25:d=5','-f','lavfi','-i','sine=frequency=440:duration=0.5',
      '-vf',"drawbox=color=blue:t=fill:enable='gte(t,4)',setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709",
      '-af','adelay=4300,apad','-c:v','libx264','-threads','1','-pix_fmt','yuv420p','-c:a','aac','-movflags','+write_colr','-shortest',source)
    run('-i',source,'-frames:v','1','-threads','1',thumb)
    const assets = makeLocalPrivateAssets(join(root,'assets'))
    const actor = 'synthetic-ceo'
    const upload = async (kind,path,type) => assets.put(actor,kind,new File([await readFile(path)],kind,{type}))
    const row = {...createGiftDraft('gift',{name:'Fixture',coinPrice:100,category:'Test',
      durationMode:'freeze',durationMs:6000,video:await upload('video',source,'video/mp4'),
      thumbnail:await upload('thumbnail',thumb,'image/png')}),revision:7}
    let render
    const action = createStudioActions({mode:'private-qa',canManage:id=>id===actor,
      records:{read:()=>row,change:receipt=>{render=receipt.render;return {revision:8}}},assets})
    const args = {giftId:row.id,expectedRevision:7,kind:'video',objectKey:row.video.objectKey,normalizedHold:true}
    await assert.rejects(action(actor,'preview',{...args,expectedRevision:6}),{status:409})
    await assert.rejects(action('other','preview',args),{status:403})
    const preview = await action(actor,'preview',args)
    await action(actor,'publish',{giftId:row.id,expectedRevision:7,confirmed:true})
    assert.deepEqual(preview.bytes,await assets.read(actor,render.objectKey))
    await writeFile(output,preview.bytes)
    const streams = JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',output])).streams
    assert.equal(streams.filter(s=>s.codec_type==='audio').length,1)
    assert.equal(Number(streams.find(s=>s.codec_type==='video').duration),6)
    const pixel = (p,t) => [...run('-ss',String(t),'-i',p,'-frames:v','1','-an','-vf','scale=1:1',
      '-f','rawvideo','-pix_fmt','rgb24','pipe:1')]
    const audioPeak = (p,t) => run('-ss',String(t),'-i',p,'-t','0.15','-vn','-ac','1','-f','s16le','pipe:1')
      .reduce((peak,_byte,i,buf)=>i%2?peak:Math.max(peak,Math.abs(buf.readInt16LE(i))),0)
    assert.ok(pixel(output,2)[0]>200)
    const final = pixel(source,4.9)
    assert.ok(final[2]>200)
    for(const t of [4.9,5.2,5.9]) assert.ok(pixel(output,t).every((value,i)=>Math.abs(value-final[i])<=5))
    assert.ok(audioPeak(output,2)<50)
    assert.ok(audioPeak(output,4.6)>1000)
    assert.ok(audioPeak(output,5.4)<50)
  } finally {
    await rm(root,{recursive:true,force:true})
  }
})
