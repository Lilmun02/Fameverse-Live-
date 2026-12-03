import { expect, test } from '@playwright/test'

test.use({ timezoneId: 'America/Los_Angeles', serviceWorkers: 'block' })

const localOrigin = 'http://127.0.0.1:5175'
const first = {
  channel: 'fixture-web', backend_revision: 42, release_label: 'fixture-release-a',
  updated_at: '2026-12-01T12:34:56.123456+02:00',
}
const second = {
  channel: 'fixture-mobile', backend_revision: '9007199254740993', release_label: 'fixture-release-b',
  updated_at: '2026-11-30T23:59:59Z',
}
const third = {
  channel: '<script>fixture()</script>', backend_revision: '9223372036854775807',
  release_label: '<img src=x onerror=fixture()>', updated_at: '2024-03-01T00:30:00.000001+02:00',
}

// Every HTTP request is intercepted. Only local GET fixture assets may pass;
// all owner API responses are fake and every other request is aborted.
async function isolate(page, responses) {
  const requests = []
  const blocked = []
  await page.context().routeWebSocket('**/*', ws => ws.close())
  await page.context().route('**/*', async route => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.origin !== localOrigin) {
      blocked.push(request.url())
      return route.abort()
    }
    if (url.pathname === '/api/owner/control' || url.pathname === '/api/owner/console') {
      let body
      try { body = request.postDataJSON() } catch { body = null }
      requests.push({ path: url.pathname, method: request.method(), body })
      if (request.method() !== 'POST') return route.abort()
      if (url.pathname === '/api/owner/control' && body?.action === 'access') {
        return route.fulfill({ json: { authorized: true, mode: 'owner-access' } })
      }
      if (url.pathname === '/api/owner/console' && body?.action === 'read' && body.section === 'system') {
        const response = responses.shift()
        if (!response) return route.fulfill({ status: 500, json: { error: 'Unexpected read' } })
        if (typeof response === 'function') return response(route)
        return route.fulfill(response)
      }
      return route.abort()
    }
    if (request.method() === 'GET' && !url.pathname.startsWith('/api/')) return route.continue()
    blocked.push(request.url())
    return route.abort()
  })
  return { requests, blocked }
}

const ok = data => ({ json: { authorized: true, ...data } })
async function openSystem(page) {
  await page.goto('/tests/fixtures/owner.html?section=system')
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
}
async function noMutations(page, traffic, expectedReads) {
  await expect(page.locator('.fv-oc-section-content button')).toHaveCount(0)
  await expect(page.locator('.fv-oc-toolbar, .fv-oc-modal, .fv-oc-row-actions')).toHaveCount(0)
  expect(traffic.requests.filter(request => request.path === '/api/owner/console').map(request => request.body.action))
    .toEqual(Array(expectedReads).fill('read'))
  expect(traffic.requests.filter(request => request.body?.action === 'execute_action')).toHaveLength(0)
  expect(traffic.requests.every(request => request.method === 'POST' && (
    (request.path === '/api/owner/control' && request.body?.action === 'access') ||
    (request.path === '/api/owner/console' && request.body?.action === 'read' && request.body.section === 'system')
  ))).toBe(true)
}

test('renders all returned fields as UTC in each read-only release record', async ({ page }) => {
  const traffic = await isolate(page, [ok({ items: [first, second, third], controls: {
    mode: 'restricted-execution', executable: ['system_maintenance', 'staff_permission', 'review_support', 'approve_badge'],
  } })])
  await openSystem(page)
  const records = page.locator('.fv-oc-record')
  await expect(records).toHaveCount(3)
  await expect(records.nth(0)).toContainText('Channel: "fixture-web"')
  await expect(records.nth(0)).toContainText('Backend revision: 42')
  await expect(records.nth(0)).toContainText('Release label: "fixture-release-a"')
  await expect(records.nth(0)).toContainText('Updated at (UTC): 2026-12-01T10:34:56.123456Z')
  await expect(records.nth(1)).toContainText('Channel: "fixture-mobile"')
  await expect(records.nth(1)).toContainText('Backend revision: 9007199254740993')
  await expect(records.nth(1)).toContainText('Release label: "fixture-release-b"')
  await expect(records.nth(1)).toContainText('Updated at (UTC): 2026-11-30T23:59:59.000Z')
  await expect(records.nth(2)).toContainText('Channel: "<script>fixture()</script>"')
  await expect(records.nth(2)).toContainText('Backend revision: 9223372036854775807')
  await expect(records.nth(2)).toContainText(String.raw`Release label: "<img\u0020src=x\u0020onerror=fixture()>"`)
  await expect(records.nth(2)).toContainText('Updated at (UTC): 2024-02-29T22:30:00.000001Z')
  await expect(records.nth(2).locator('script, img')).toHaveCount(0)
  await expect(records.nth(2).locator('strong')).toHaveText('Channel: "<script>fixture()</script>"')
  await expect(page.locator('.fv-oc-section-content')).not.toContainText(/\b(latest|healthy|health|up.to.date)\b/i)
  const external = ['http://example.invalid/system-fixture', 'https://example.invalid/system-fixture']
  expect(await page.evaluate(urls => Promise.all(urls.map(url =>
    fetch(url, { mode: 'no-cors' }).then(() => 'sent', () => 'blocked'))), external)).toEqual(['blocked', 'blocked'])
  expect(traffic.blocked).toEqual(expect.arrayContaining(external))
  await noMutations(page, traffic, 1)
})

test('preserves distinct valid text values with visible, reversible escaping', async ({ page }) => {
  const rows = [
    { channel: 'pwa', release_label: 'release' },
    { channel: ' pwa ', release_label: ' release ' },
    { channel: '', release_label: '' },
    { channel: '  ', release_label: '  ' },
    { channel: '\t\n', release_label: ' \t\n ' },
    { channel: '\u00a0\u200b\u202e\u2028\u007f', release_label: '\u2066e\u0301\u2069\u{e0100}' },
    { channel: 'Unavailable', release_label: 'Unavailable' },
    { channel: '\\u0020', release_label: 'a"\\b' },
    { channel: 'xss', release_label: '<svg/onload=globalThis.fixtureXss=1>' },
  ].map(row => ({ ...row, backend_revision: 1, updated_at: '2026-12-01T00:00:00Z' }))
  const expected = [
    ['"pwa"', '"release"'],
    [String.raw`"\u0020pwa\u0020"`, String.raw`"\u0020release\u0020"`],
    ['""', '""'],
    [String.raw`"\u0020\u0020"`, String.raw`"\u0020\u0020"`],
    [String.raw`"\t\n"`, String.raw`"\u0020\t\n\u0020"`],
    [String.raw`"\u00a0\u200b\u202e\u2028\u007f"`, String.raw`"\u2066e\u0301\u2069\udb40\udd00"`],
    ['"Unavailable"', '"Unavailable"'],
    [String.raw`"\\u0020"`, String.raw`"a\"\\b"`],
    ['"xss"', '"<svg/onload=globalThis.fixtureXss=1>"'],
  ]
  const traffic = await isolate(page, [ok({ items: rows })])
  await openSystem(page)
  const records = page.locator('.fv-oc-record')
  await expect(records).toHaveCount(rows.length)
  for (let i = 0; i < rows.length; i++) {
    await expect(records.nth(i).locator('strong')).toHaveText('Channel: ' + expected[i][0])
    await expect(records.nth(i).locator('span').nth(1)).toHaveText('Release label: ' + expected[i][1])
    const channelText = await records.nth(i).locator('strong').textContent()
    const labelText = await records.nth(i).locator('span').nth(1).textContent()
    expect(JSON.parse(channelText.slice('Channel: '.length))).toBe(rows[i].channel)
    expect(JSON.parse(labelText.slice('Release label: '.length))).toBe(rows[i].release_label)
  }
  await expect(records.locator('svg, script, img')).toHaveCount(0)
  expect(await page.evaluate(() => globalThis.fixtureXss)).toBeUndefined()
  await noMutations(page, traffic, 1)
})

test('bounds large escaped fields and discloses a reversible prefix and UTF-16 counts', async ({ page }) => {
  // Allow for fixture transfer and parsing; this is not a privacy timing test.
  test.setTimeout(60_000)
  const spaces = ' '.repeat(1_000_000)
  const invisible = '\u{e0100}'.repeat(500_000)
  // A surrogate pair straddles the 1024-code-unit cutoff.
  const acrossPair = 'a'.repeat(1023) + '😀' + 'ñ'.repeat(500_000)
  const oversizedRevision = '1'.repeat(1_000_000)
  const rows = [
    { channel: spaces, release_label: spaces, updated_at: spaces, backend_revision: oversizedRevision },
    { channel: invisible, release_label: spaces, updated_at: invisible, backend_revision: '42' },
    { channel: acrossPair, release_label: spaces, updated_at: acrossPair, backend_revision: '1' },
  ]
  // Verify the numeric regex is never applied to the oversized revision.
  await page.addInitScript(() => {
    const original = RegExp.prototype.test
    globalThis.oversizedRevisionRegexCalls = 0
    RegExp.prototype.test = function (value) {
      if (typeof value === 'string' && value.length === 1_000_000 && value[0] === '1' && value.at(-1) === '1') {
        globalThis.oversizedRevisionRegexCalls++
      }
      return original.call(this, value)
    }
  })
  const traffic = await isolate(page, [ok({ items: rows })])
  await openSystem(page)
  const records = page.locator('.fv-oc-record')
  await expect(records).toHaveCount(rows.length)
  for (let i = 0; i < rows.length; i++) {
    const fields = [
      [records.nth(i).locator('strong'), 'Channel: ', rows[i].channel],
      [records.nth(i).locator('span').nth(1), 'Release label: ', rows[i].release_label],
      [records.nth(i).locator('span').nth(2), 'Updated at (Unconverted source): ', rows[i].updated_at],
    ]
    for (const [locator, label, source] of fields) {
      const shown = source === acrossPair ? 1023 : 1024
      const suffix = ` (truncated: ${shown} of ${source.length} UTF-16 code units shown)`
      const displayed = await locator.textContent()
      expect(displayed.startsWith(label)).toBe(true)
      expect(displayed.endsWith(suffix)).toBe(true)
      const encodedPrefix = displayed.slice(label.length, -suffix.length)
      expect(JSON.parse(encodedPrefix)).toBe(source.slice(0, shown))
      expect(encodedPrefix.length).toBeLessThanOrEqual(6 * 1024 + 2)
      if (source === spaces) expect(encodedPrefix).toBe('"' + String.raw`\u0020`.repeat(shown) + '"')
      if (source === invisible) expect(encodedPrefix).toBe('"' + String.raw`\udb40\udd00`.repeat(shown / 2) + '"')
    }
    expect((await records.nth(i).textContent()).length).toBeLessThan(20_000)
  }
  await expect(records.nth(0).locator('span').first()).toHaveText('Backend revision: Unavailable')
  await expect(records.nth(1).locator('span').first()).toHaveText('Backend revision: 42')
  expect(await page.evaluate(() => globalThis.oversizedRevisionRegexCalls)).toBe(0)
  expect(traffic.blocked).toEqual([])
  await noMutations(page, traffic, 1)
})

test('keeps strings through 1024 UTF-16 units exact and handles cutoff boundaries', async ({ page }) => {
  const exact = 'x'.repeat(1022) + '😀'
  const justOver = 'x'.repeat(1025)
  const splitPair = 'x'.repeat(1023) + '😀' + 'z'
  const loneHigh = 'x'.repeat(1023) + '\ud800' + 'z'
  const rows = [exact, justOver, splitPair, loneHigh].map(value => ({
    channel: value, release_label: value, updated_at: value, backend_revision: '9223372036854775807',
  }))
  const traffic = await isolate(page, [ok({ items: rows })])
  await openSystem(page)
  const records = page.locator('.fv-oc-record')
  await expect(records).toHaveCount(rows.length)
  for (let i = 0; i < rows.length; i++) {
    const shown = i === 2 ? 1023 : 1024
    const suffix = i === 0 ? '' : ` (truncated: ${shown} of ${rows[i].channel.length} UTF-16 code units shown)`
    const fields = [
      [records.nth(i).locator('strong'), 'Channel: '],
      [records.nth(i).locator('span').nth(1), 'Release label: '],
      [records.nth(i).locator('span').nth(2), 'Updated at (Unconverted source): '],
    ]
    for (const [locator, label] of fields) {
      const displayed = await locator.textContent()
      expect(displayed.startsWith(label)).toBe(true)
      if (suffix) expect(displayed.endsWith(suffix)).toBe(true)
      const encoded = displayed.slice(label.length, suffix ? -suffix.length : undefined)
      expect(JSON.parse(encoded)).toBe(rows[i].channel.slice(0, shown))
      if (!suffix) expect(displayed).not.toContain('truncated')
    }
    await expect(records.nth(i).locator('span').first()).toHaveText('Backend revision: 9223372036854775807')
  }
  expect(traffic.blocked).toEqual([])
  await noMutations(page, traffic, 1)
})

test('preserves unconverted timestamp strings and distinguishes missing values from UTC', async ({ page }) => {
  const raw = [
    'infinity', '-infinity', '10000-01-01T00:00:00Z', '294276-12-31T23:59:59.999999Z',
    '4713-01-01T00:00:00 BC', '9999-12-31T23:59:59.999999-00:01',
    '0001-01-01T00:00:00.000001+00:01',
    '2026-02-30T12:00:00Z', '2025-02-29T12:00:00Z', '2026-12-01T12:00:00',
    '2026-13-01T00:00:00Z', '2026-12-01T24:00:00Z', '2026-12-01T12:00:60Z',
    '2026-12-01T12:00:00+24:00', '2026-12-01T12:00:00.1234567Z',
    '', 'Unavailable', '<svg/onload=globalThis.timestampXss=1>\u202e \n"\\end',
  ]
  const normalized = [
    ['2026-12-31T23:30:00.123456-02:00', '2027-01-01T01:30:00.123456Z'],
    ['2026-01-01T00:30:00.000001+02:00', '2025-12-31T22:30:00.000001Z'],
    ['9999-12-31T23:59:59.999999Z', '9999-12-31T23:59:59.999999Z'],
    ['0001-01-01T00:00:00Z', '0001-01-01T00:00:00.000Z'],
  ]
  const missing = [undefined, null, 0, false, {}, []]
  const values = [...raw, ...normalized.map(([source]) => source), ...missing]
  const traffic = await isolate(page, [ok({ items: values.map(updated_at => ({ updated_at })) })])
  await openSystem(page)
  const records = page.locator('.fv-oc-record')
  await expect(records).toHaveCount(values.length)
  const timestamp = i => records.nth(i).locator('span').nth(2)
  const rawPrefix = 'Updated at (Unconverted source): '
  for (let i = 0; i < raw.length; i++) {
    const displayed = await timestamp(i).textContent()
    expect(displayed.startsWith(rawPrefix)).toBe(true)
    expect(JSON.parse(displayed.slice(rawPrefix.length))).toBe(raw[i])
    expect(displayed).not.toContain('(UTC)')
  }
  await expect(timestamp(raw.length - 1)).toHaveText(String.raw`Updated at (Unconverted source): "<svg/onload=globalThis.timestampXss=1>\u202e\u0020\n\"\\end"`)
  for (let i = 0; i < normalized.length; i++) {
    await expect(timestamp(raw.length + i)).toHaveText(`Updated at (UTC): ${normalized[i][1]}`)
  }
  for (let i = 0; i < missing.length; i++) {
    await expect(timestamp(raw.length + normalized.length + i)).toHaveText('Updated at: Unavailable')
  }
  await expect(records.locator('svg, script, img')).toHaveCount(0)
  expect(await page.evaluate(() => globalThis.timestampXss)).toBeUndefined()
  await noMutations(page, traffic, 1)
})

test('unsafe raw JSON revision is unavailable; string fixtures do not prove backend transport', async ({ page }) => {
  const body = `{"authorized":true,"items":[
    {"channel":"raw-bigint","backend_revision":9007199254740993,"release_label":"r","updated_at":"2026-12-01T00:00:00Z"},
    {"channel":"string-bigint","backend_revision":"9007199254740993","release_label":"r","updated_at":"2026-12-01T00:00:00Z"},
    {"channel":"max-safe","backend_revision":9007199254740991,"release_label":"r","updated_at":"2026-12-01T00:00:00Z"}
  ]}`
  const traffic = await isolate(page, [{ contentType: 'application/json', body }])
  await openSystem(page)
  const records = page.locator('.fv-oc-record')
  await expect(records).toHaveCount(3)
  await expect(records.nth(0)).toContainText('Backend revision: Unavailable')
  await expect(records.nth(1)).toContainText('Backend revision: 9007199254740993')
  await expect(records.nth(2)).toContainText('Backend revision: 9007199254740991')
  await noMutations(page, traffic, 1)
})

test('malformed records and fields preserve timestamp strings without inventing values', async ({ page }) => {
  const traffic = await isolate(page, [ok({ items: [
    null, [], 'bad', {},
    { channel: '', backend_revision: -1, release_label: {}, updated_at: '2026-02-30T12:00:00Z' },
    { channel: 7, backend_revision: 9007199254740992, release_label: false, updated_at: '2026-12-01T12:00:00' },
    { channel: 'fixture-valid', backend_revision: '0', release_label: '  ', updated_at: 0 },
    { channel: null, backend_revision: '9223372036854775808', release_label: null, updated_at: '2025-02-29T12:00:00Z' },
  ] })])
  await openSystem(page)
  const records = page.locator('.fv-oc-record')
  await expect(records).toHaveCount(8)
  for (const i of [0, 1, 2, 3, 5]) {
    await expect(records.nth(i)).toContainText('Channel: Unavailable')
    await expect(records.nth(i)).toContainText('Backend revision: Unavailable')
    await expect(records.nth(i)).toContainText('Release label: Unavailable')
  }
  for (const i of [0, 1, 2, 3]) await expect(records.nth(i)).toContainText('Updated at: Unavailable')
  await expect(records.nth(5)).toContainText('Updated at (Unconverted source): "2026-12-01T12:00:00"')
  await expect(records.nth(4)).toContainText('Channel: ""')
  await expect(records.nth(4)).toContainText('Backend revision: Unavailable')
  await expect(records.nth(4)).toContainText('Release label: Unavailable')
  await expect(records.nth(4)).toContainText('Updated at (Unconverted source): "2026-02-30T12:00:00Z"')
  await expect(records.nth(6)).toContainText('Channel: "fixture-valid"')
  await expect(records.nth(6)).toContainText('Backend revision: Unavailable')
  await expect(records.nth(6)).toContainText(String.raw`Release label: "\u0020\u0020"`)
  await expect(records.nth(6)).toContainText('Updated at: Unavailable')
  await expect(records.nth(7)).toContainText('Channel: Unavailable')
  await expect(records.nth(7)).toContainText('Backend revision: Unavailable')
  await expect(records.nth(7)).toContainText('Release label: Unavailable')
  await expect(records.nth(7)).toContainText('Updated at (Unconverted source): "2025-02-29T12:00:00Z"')
  await expect(page.locator('.fv-oc-section-content')).not.toContainText(/Invalid Date|\[object Object\]|NaN/)
  await noMutations(page, traffic, 1)
})

test('empty and malformed item collections are explicitly unavailable', async ({ page }) => {
  const traffic = await isolate(page, [ok({ items: [] }), ok({ items: {} }), ok({})])
  await openSystem(page)
  await expect(page.getByText(/No records are available to your current authorized view/)).toBeVisible()
  await expect(page.locator('.fv-oc-record')).toHaveCount(0)
  await page.getByRole('button', { name: 'Refresh' }).click()
  await expect(page.getByText('Release state records unavailable.', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Refresh' }).click()
  await expect.poll(() => traffic.requests.filter(r => r.path === '/api/owner/console').length).toBe(3)
  await expect(page.getByText('Release state records unavailable.', { exact: true })).toBeVisible()
  await expect(page.locator('.fv-oc-record')).toHaveCount(0)
  await noMutations(page, traffic, 3)
})

test('unavailable and error responses display no stale records and retry performs a read', async ({ page }) => {
  const traffic = await isolate(page, [
    ok({ items: [first] }),
    ok({ availability: 'unavailable', message: 'Fixture release source unavailable.' }),
    { status: 500, json: { error: 'Fixture read failed.' } },
    ok({ items: [second] }),
  ])
  await openSystem(page)
  await expect(page.locator('.fv-oc-record')).toContainText('Channel: "fixture-web"')
  await page.getByRole('button', { name: 'Refresh' }).click()
  await expect(page.getByText('Fixture release source unavailable.', { exact: true })).toBeVisible()
  await expect(page.locator('.fv-oc-record')).toHaveCount(0)
  await expect(page.getByText(/fixture-release-a/)).toHaveCount(0)
  await page.getByRole('button', { name: 'Refresh' }).click()
  await expect(page.getByText('Fixture read failed.')).toBeVisible()
  await expect(page.locator('.fv-oc-record')).toHaveCount(0)
  await page.getByRole('button', { name: 'Retry', exact: true }).click()
  await expect(page.locator('.fv-oc-record')).toContainText('Channel: "fixture-mobile"')
  await noMutations(page, traffic, 4)
})

test('refresh replaces old records and a later 403 clears the workspace and re-locks', async ({ page }) => {
  const traffic = await isolate(page, [
    ok({ items: [first] }), ok({ items: [second] }),
    { status: 403, contentType: 'text/plain', body: 'Fixture access revoked' },
    ok({ items: [first] }),
  ])
  await openSystem(page)
  await expect(page.locator('.fv-oc-record')).toContainText('Channel: "fixture-web"')
  await page.getByRole('button', { name: 'Refresh' }).click()
  await expect(page.locator('.fv-oc-record')).toContainText('Channel: "fixture-mobile"')
  await expect(page.getByText(/fixture-release-a/)).toHaveCount(0)
  await noMutations(page, traffic, 2)
  await page.getByRole('button', { name: 'Refresh' }).click()
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  await expect(page.locator('.fv-oc-shell')).toHaveCount(0)
  await expect(page.getByText(/fixture-release-[ab]/)).toHaveCount(0)
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await expect(page.locator('.fv-oc-record')).toContainText('Channel: "fixture-web"')
  expect(traffic.requests.filter(r => r.path === '/api/owner/control')).toHaveLength(2)
  await noMutations(page, traffic, 4)
})

test('a delayed older system read cannot overwrite a newer refresh', async ({ page }) => {
  let releaseFirst
  const firstMayFinish = new Promise(resolve => { releaseFirst = resolve })
  let firstFulfilled = false
  const traffic = await isolate(page, [
    async route => {
      await firstMayFinish
      await route.fulfill(ok({ items: [first] }))
      firstFulfilled = true
    },
    ok({ items: [second] }),
  ])
  // Simulate a transport that delivers the old response even after abort.
  await page.addInitScript(() => {
    const originalFetch = globalThis.fetch
    let firstSystemRead = true
    globalThis.fetch = (input, init) => {
      if (input === '/api/owner/console' && firstSystemRead) {
        firstSystemRead = false
        return originalFetch(input, { ...init, signal: undefined }).then(response => {
          globalThis.delayedSystemReadDelivered = true
          return response
        })
      }
      return originalFetch(input, init)
    }
  })
  try {
    await openSystem(page)
    await expect.poll(() => traffic.requests.filter(r => r.path === '/api/owner/console').length).toBe(1)
    await page.getByRole('button', { name: 'Refresh' }).click()
    await expect(page.locator('.fv-oc-record')).toContainText('Channel: "fixture-mobile"')
    releaseFirst()
    await expect.poll(() => firstFulfilled).toBe(true)
    await expect.poll(() => page.evaluate(() => globalThis.delayedSystemReadDelivered === true)).toBe(true)
    await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 0)))
    await expect(page.locator('.fv-oc-record')).toContainText('Channel: "fixture-mobile"')
    await expect(page.getByText(/fixture-release-a/)).toHaveCount(0)
    await noMutations(page, traffic, 2)
  } finally {
    releaseFirst()
  }
})
