// Trusted-worker preflight for quarantined local files. No uploads or publication.
import { execFileSync } from 'node:child_process'
import { lstatSync } from 'node:fs'
import { extname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const supported = new Set(['.mp4', '.webm'])
const allowedSize = 64 * 1024 * 1024

function run(bin, args, maxBuffer = 512 * 1024) {
  return execFileSync(bin, args, {
    timeout: 20_000, maxBuffer, stdio: ['ignore', 'pipe', 'pipe'],
  })
}

function decodeAlpha(path, width, height) {
  // Read several scaled alpha frames using the decoder that exposes WebM alpha.
  // A header tag alone is not proof of a usable transparent overlay.
  const bytes = run('ffmpeg', [
    '-v', 'error', '-protocol_whitelist', 'file,pipe',
    '-f', 'matroska', '-c:v', 'libvpx-vp9', '-i', path, '-map', '0:v:0',
    '-vf', 'fps=8,alphaextract,scale=64:64:flags=neighbor', '-frames:v', '120',
    '-pix_fmt', 'gray', '-f', 'rawvideo', 'pipe:1',
  ])
  return width > 0 && height > 0 && bytes.some(a => a < 32) && bytes.some(a => a > 223)
}

export function probeGiftStudioMedia(input) {
  const path = resolve(input)
  const ext = extname(path).toLowerCase()
  const stat = lstatSync(path)
  if (!supported.has(ext) || !stat.isFile() || stat.size < 1 || stat.size > allowedSize) {
    throw new TypeError('Use a quarantined MP4 or WebM file within the preflight limit.')
  }
  const meta = JSON.parse(run('ffprobe', [
    '-v', 'error', '-protocol_whitelist', 'file,pipe', '-f', ext === '.mp4' ? 'mov' : 'matroska', '-show_streams', '-show_format', '-of', 'json', path,
  ]).toString('utf8'))
  const videos = meta.streams.filter(s => s.codec_type === 'video' && s.disposition?.attached_pic !== 1)
  const audio = meta.streams.filter(s => s.codec_type === 'audio')
  if (videos.length !== 1 || audio.length > 1 || meta.streams.some(s => s.codec_type === 'subtitle')) {
    throw new Error('Expected one video, at most one audio track, and no subtitle tracks.')
  }
  const v = videos[0]
  const durationMs = Math.round(Number(meta.format?.duration) * 1000)
  if (!Number.isSafeInteger(durationMs) || durationMs < 1 || !v.width || !v.height || v.width > 4096 || v.height > 4096) {
    throw new Error('Media duration or dimensions could not be accepted.')
  }
  const issues = []
  const alphaClaimed = String(v.tags?.alpha_mode ?? v.tags?.ALPHA_MODE ?? '') === '1'
  const hasAlpha = ext === '.webm' && v.codec_name === 'vp9' && alphaClaimed
    ? decodeAlpha(path, v.width, v.height) : false
  if (alphaClaimed && !hasAlpha) issues.push('Transparency tag did not produce a usable alpha mask.')
  const compatiblePhonePreview = ext === '.mp4' && v.codec_name === 'h264' &&
    v.pix_fmt === 'yuv420p' && audio.every(s => s.codec_name === 'aac')
  if (!compatiblePhonePreview) issues.push('Provide a separate H.264/AAC MP4 phone preview.')
  if (!hasAlpha) issues.push('This asset does not verify transparent livestream playback.')
  if (v.color_space !== 'bt709' || v.color_transfer !== 'bt709' || v.color_primaries !== 'bt709') {
    issues.push('BT.709 color metadata is missing or different; compare on both target devices.')
  }
  return {
    metadata: { mimeType: ext === '.mp4' ? 'video/mp4' : 'video/webm',
      byteLength: stat.size, durationMs, width: v.width, height: v.height,
      audioTracks: audio.length, hasAlpha },
    compatiblePhonePreview, issues,
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 3) throw new Error('Pass one local quarantined video file.')
  process.stdout.write(JSON.stringify(probeGiftStudioMedia(process.argv[2]), null, 2) + '\n')
}
