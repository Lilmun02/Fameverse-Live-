import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createStudioActions } from '../../../src/server/gift-studio/studioActions.mjs'
import { makeStudioRecords } from '../../../src/server/gift-studio/studioRecords.mjs'
import { createStudioTransport } from '../../../src/server/gift-studio/studioTransport.mjs'
import { makeLocalPrivateAssets } from '../../../src/server/gift-studio/studioWorkerMedia.mjs'

export const owner = '00000000-0000-4000-8000-000000000001'
export const second = '00000000-0000-4000-8000-000000000002'
export const unrelated = '00000000-0000-4000-8000-000000000003'
const mime = {video:'video/mp4',thumbnail:'image/png',audio:'audio/wav'}

export async function openRehearsal({duration=1}={}) {
  const {PGlite} = await import(process.env.PGLITE_MODULE ? pathToFileURL(process.env.PGLITE_MODULE).href : '@electric-sql/pglite')
  const db = new PGlite()
  const dir = await mkdtemp(join(tmpdir(),'gift-studio-'))
  const close = async () => {
    try {await db.close()}
    finally {await rm(dir,{recursive:true,force:true})}
  }
  try {
    await db.exec('create role anon; create role authenticated; create role service_role;')
    for (const name of ['private-revision-store.sql','private-revision-read.sql']) {
      await db.exec(await readFile(new URL('../../../docs/gift-studio/'+name,import.meta.url),'utf8'))
    }
    await db.query('insert into gift_studio_private.ceo_seat values (1,$1),(2,$2)',[owner,second])
    await db.exec('set role service_role')
    const action = createStudioActions({
      mode:'private-qa',
      canManage:id => [owner,second].includes(id), // Synthetic test seats only.
      records:makeStudioRecords(db.query.bind(db)),
      assets:makeLocalPrivateAssets(join(dir,'private')),
    })
    let actor = owner // Simulated Codex output, never taken from the request.
    const transport = createStudioTransport({verifyOwnerRequest:() => actor,action})
    const setActor = value => {actor = value}
    const request = (operation, input = {}) => {
      const upload = operation === 'upload'
      const body = upload ? new FormData() : JSON.stringify({operation,...input})
      if (upload) for (const [key,value] of Object.entries({operation,...input})) body.append(key,value)
      return transport(new Request('https://isolated.invalid/api/owner/gift-studio',{
        method:'POST',body,headers:upload ? undefined : {'Content-Type':'application/json'},
      }))
    }
    const files = {video:'sample.mp4',thumbnail:'sample.png',audio:'sample.wav'}
    const ffmpeg = args => execFileSync('ffmpeg',['-v','error','-nostdin',...args],{timeout:10_000})
    ffmpeg(['-f','lavfi','-i','color=red:s=64x96:r=25:d='+duration,'-f','lavfi','-i','sine=frequency=220:duration='+duration,
      '-vf','setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709','-movflags','+write_colr','-c:v','libx264','-threads','1','-pix_fmt','yuv420p','-colorspace','bt709','-color_trc','bt709',
      '-color_primaries','bt709','-c:a','aac','-shortest',join(dir,files.video)])
    ffmpeg(['-f','lavfi','-i','color=blue:s=64x96','-frames:v','1','-threads','1',join(dir,files.thumbnail)])
    ffmpeg(['-f','lavfi','-i','sine=frequency=330:duration=0.4','-c:a','pcm_s16le',join(dir,files.audio)])
    const sample = async kind => ({
      name:files[kind],mimeType:mime[kind],buffer:await readFile(join(dir,files[kind])),
    })
    return {db,request,close,transport,setActor,sample}
  } catch (error) {
    await close()
    throw error
  }
}
