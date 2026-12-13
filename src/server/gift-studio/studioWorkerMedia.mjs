// Local, isolated staging worker. Do not deploy an FFmpeg subprocess inside an
// internet-facing serverless route. Production needs sandboxed, quota-bound jobs.
import { execFile } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, writeFile, rm, stat, link } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'

const exec = promisify(execFile)
const formats = {
  video: {'video/mp4':'mov','video/webm':'matroska'},
  thumbnail: {'image/png':'png_pipe','image/jpeg':'jpeg_pipe','image/webp':'webp_pipe'},
  audio: {'audio/mpeg':'mp3','audio/mp4':'mov','audio/aac':'aac','audio/wav':'wav'},
}
export const MAX_ASSET_BYTES = 24 * 1024 * 1024
const allowedKeys = /^(?:video|thumbnail|audio)\/[0-9a-f-]{36}$/

function badMedia() {
  return Object.assign(new Error('The uploaded file is unsupported, invalid, or exceeds the media limits.'), {status:400})
}
async function verify(path, kind, file) {
  const format = formats[kind]?.[file.type]
  if (typeof format !== 'string') throw badMedia()
  const args = ['-v','error','-protocol_whitelist','file,pipe','-f',format]
  if (format === 'mov') args.push('-enable_drefs','0','-use_absolute_path','0')
  const result = await exec('ffprobe', [...args,'-show_streams','-show_format','-of','json',path],
    {timeout:12_000,maxBuffer:256*1024}).catch(() => {throw badMedia()})
  const {streams,format:container} = JSON.parse(result.stdout)
  const video = streams.filter(s => s.codec_type === 'video')
  const audio = streams.filter(s => s.codec_type === 'audio')
  const v = video[0]
  const expected = {video:[1,0,1], thumbnail:[1,0,0], audio:[0,1,1]}[kind]
  if (streams.length !== video.length + audio.length || video.length !== expected[0] ||
      audio.length < expected[1] || audio.length > expected[2] || v?.disposition?.attached_pic === 1 ||
      (v && (!v.width || !v.height || v.width > 2160 || v.height > 3840))) throw badMedia()
  const durationMs = Math.round(Number(container?.duration) * 1000)
  const videoDurationMs = Math.round(Number(v?.duration) * 1000)
  if (kind !== 'thumbnail' && (!Number.isSafeInteger(durationMs) || durationMs < 1 || durationMs > 60_000)) throw badMedia()
  if (kind === 'thumbnail' &&
      !({'image/png':'png','image/jpeg':'mjpeg','image/webp':'webp'}[file.type] === v.codec_name)) throw badMedia()
  if (kind === 'audio' && !(
    file.type === 'audio/mpeg' ? audio[0].codec_name === 'mp3' : file.type === 'audio/wav'
      ? audio[0].codec_name?.startsWith('pcm_') : audio[0].codec_name === 'aac')) throw badMedia()
  await exec('ffmpeg', [...args,'-threads','1','-i',path,'-t','1','-f','null','-'],
    {timeout:15_000,maxBuffer:128*1024}).catch(() => {throw badMedia()})
  const playbackCompatible = kind === 'video' && file.type === 'video/mp4' && v.codec_name === 'h264' &&
    v.pix_fmt === 'yuv420p' && [v.color_space,v.color_primaries,v.color_transfer].every(s => s === 'bt709') &&
    audio.every(s => s.codec_name === 'aac')
  return {
    mimeType:file.type, byteLength:file.size,
    ...(v && {width:v.width,height:v.height}),
    ...(kind !== 'thumbnail' && {durationMs,audioTracks:audio.length}),
    // This worker stages only native-compatible MP4. Do not infer verified
    // WebM transparency from metadata; Assignment 006 has a separate alpha probe.
    ...(kind === 'video' && {hasAlpha:false,playbackCompatible,videoDurationMs:Number.isSafeInteger(videoDurationMs) ? videoDurationMs : null}),
  }
}

export function makeLocalPrivateAssets(directory) {
  const root = resolve(directory)
  const pathFor = key => {
    if (!allowedKeys.test(key)) throw badMedia()
    return join(root,key)
  }
  return {
    async render(_actor, gift, plan) {
      const objectKey = 'video/' + randomUUID()
      const path = pathFor(objectKey)
      const source = pathFor(gift.video.objectKey)
      const audio = gift.audio && pathFor(gift.audio.objectKey)
      const withSound = plan.audioSource !== 'none'
      const hold = gift.durationMode === 'freeze'
      const holdMs = hold ? plan.durationMs - gift.video.videoDurationMs : 0
      if (hold && (!Number.isSafeInteger(gift.video.videoDurationMs) || holdMs <= 0)) throw badMedia()
      const cacheKey = createHash('sha256').update(JSON.stringify([
        'hold-v1',gift.video.objectKey,gift.audio?.objectKey,plan.durationMs,
      ])).digest('hex')
      const pointer = join(root,'video',cacheKey+'.hold.json')
      if (hold) {
        const hit = await readFile(pointer,'utf8').catch(error => {
          if (error.code !== 'ENOENT') throw error
          return null
        })
        if (hit) return JSON.parse(hit)
      }
      const vf = ['setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709',
        ...(hold ? ['tpad=stop_mode=clone:stop_duration='+String(holdMs/1000)] : [])].join(',')
      const af = hold ? 'atrim=duration='+String(gift.video.videoDurationMs/1000)+',apad' : 'apad'
      const inputFlags = ['-protocol_whitelist','file,pipe','-threads','1']
      try {
        await exec('ffmpeg', [
          '-nostdin','-v','error',...inputFlags,'-f','mov','-enable_drefs','0','-use_absolute_path','0','-i',source,
          ...(audio ? [...inputFlags,'-f',formats.audio[gift.audio.mimeType],'-i',audio] : []),
          '-map','0:v:0',...(withSound ? ['-map',audio ? '1:a:0' : '0:a:0','-af',af,'-c:a','aac'] : ['-an']),
          '-t',String(plan.durationMs/1000),'-map_metadata','-1','-map_chapters','-1','-pix_fmt','yuv420p',
          '-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-c:v','libx264',
          '-threads','1','-preset','fast','-vf',vf,'-movflags','+faststart+write_colr','-fs',String(MAX_ASSET_BYTES),'-f','mp4',path,
        ],{timeout:30_000,maxBuffer:128*1024})
        const size = (await stat(path)).size
        if (size < 1 || size >= MAX_ASSET_BYTES) throw badMedia()
        const meta = {objectKey,...await verify(path,'video',{type:'video/mp4',size})}
        if (Math.abs(meta.durationMs - plan.durationMs) > 80 ||
            (hold && (meta.videoDurationMs === null || Math.abs(meta.videoDurationMs - plan.durationMs) > 80)) || meta.audioTracks !== (withSound ? 1 : 0)) throw badMedia()
        await writeFile(path+'.json',JSON.stringify(meta),{flag:'wx',mode:0o600})
        if (hold) {
          try {await link(path+'.json',pointer)}
          catch (error) {
            if (error.code !== 'EEXIST') throw error
            await Promise.all([rm(path,{force:true}),rm(path+'.json',{force:true})])
            return JSON.parse(await readFile(pointer,'utf8'))
          }
        }
        return meta
      } catch {
        await rm(path,{force:true})
        throw badMedia()
      }
    },
    async put(_actor, kind, file) {
      if (!file || !Number.isSafeInteger(file.size) || file.size < 1 || file.size > MAX_ASSET_BYTES ||
          typeof formats[kind]?.[file.type] !== 'string') throw badMedia()
      const objectKey = kind + '/' + randomUUID()
      const path = pathFor(objectKey)
      await mkdir(join(root,kind), {recursive:true,mode:0o700})
      try {
        await writeFile(path, Buffer.from(await file.arrayBuffer()), {flag:'wx',mode:0o600})
        const meta = {objectKey,...await verify(path,kind,file)}
        await writeFile(path+'.json',JSON.stringify(meta),{flag:'wx',mode:0o600})
        return meta
      } catch (error) {
        await rm(path,{force:true})
        throw error
      }
    },
    async lookup(_actor, key) {
      try {return JSON.parse(await readFile(pathFor(key)+'.json','utf8'))}
      catch (error) {if (error.code === 'ENOENT') return null; throw error}
    },
    async read(_actor, key) {return readFile(pathFor(key))},
  }
}
