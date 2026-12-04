import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'

const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'))
const html = readFileSync('index.html', 'utf8')
const png = (path) => readFileSync(path).subarray(0, 24)

describe('installable PWA icons', () => {
  it('keeps the original crown SVG and adds raster install sizes', () => {
    expect(manifest.icons[0].src).toBe('/icon.svg')
    for (const size of [192, 512]) {
      expect(manifest.icons).toContainEqual({ src: `/icon-${size}.png`, sizes: `${size}x${size}`, type: 'image/png', purpose: 'any' })
    }
  })

  it('gives iPhone a 180px touch icon instead of a page screenshot', () => {
    expect(html).toContain('<link rel="apple-touch-icon" href="/icon-180.png" sizes="180x180" />')
  })

  it('ships real PNG files at the declared sizes', () => {
    for (const size of [180, 192, 512]) {
      const path = `public/icon-${size}.png`
      expect(existsSync(path)).toBe(true)
      const head = png(path)
      expect(head.subarray(1, 4).toString()).toBe('PNG')
      expect(head.readUInt32BE(16)).toBe(size)
      expect(head.readUInt32BE(20)).toBe(size)
    }
  })
})
