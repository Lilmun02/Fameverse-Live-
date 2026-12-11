import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { probeGiftStudioMedia } from '../../scripts/probe-gift-studio-media.mjs'

test('probe inspects real streams and rejects a second audio track', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fv-gift-preflight-'))
  try {
    const single = join(dir, 'single.mp4')
    const double = join(dir, 'double.mp4')
    const overlay = join(dir, 'overlay.webm')
    const ff = args => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args])
    ff(['-f', 'lavfi', '-i', 'color=red:s=96x96:d=1', '-f', 'lavfi', '-i', 'sine=d=1',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709',
      '-color_trc', 'bt709', '-color_primaries', 'bt709', '-c:a', 'aac', single])
    ff(['-i', single, '-map', '0:v', '-map', '0:a', '-map', '0:a', '-c', 'copy', double])
    const info = probeGiftStudioMedia(single)
    assert.equal(info.metadata.audioTracks, 1)
    assert.equal(info.metadata.durationMs, 1000)
    assert.equal(info.compatiblePhonePreview, true)
    assert.equal(info.metadata.hasAlpha, false)
    assert.match(info.issues.join(' '), /does not verify transparent/)
    assert.throws(() => probeGiftStudioMedia(double), /at most one audio track/)
    ff(['-f', 'lavfi', '-i',
      "color=black:s=96x96:d=1,format=yuva420p,geq=lum=110:cb=128:cr=128:a='if(gte(X,48),255,0)'",
      '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', overlay])
    const alpha = probeGiftStudioMedia(overlay)
    assert.equal(alpha.metadata.hasAlpha, true)
    assert.equal(alpha.compatiblePhonePreview, false)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
