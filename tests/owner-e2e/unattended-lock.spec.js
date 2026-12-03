/* global document, window, Node, Event, Response, Headers, performance, requestAnimationFrame */
import { expect, test } from '@playwright/test'

const allow = route => route.fulfill({ json: { authorized: true, mode: 'owner-access' } })
const overview = route => route.fulfill({ json: { authorized: true, users: 1, live: 0 } })
const badgeData = { authorized: true, items: [{ user_id: '22222222-2222-4222-8222-222222222222', username: 'creator' }],
  controls: { mode: 'restricted-execution', executable: ['approve_badge'] } }
const refresh = (page, token) => page.evaluate(value => {
  window.emitOwnerTestAuthEvent('TOKEN_REFRESHED', value)
  window.setOwnerTestToken(value)
}, token)

async function setup(page, clock = true) {
  if (clock) await page.clock.install()
  // Allow only the local Vite fixture. Each owner API call must be intercepted.
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    return url.origin === 'http://127.0.0.1:5175' && !url.pathname.startsWith('/api/')
      ? route.continue() : route.abort()
  })
  await page.route('**/owner', async route => {
    const response = await route.fetch({ url: 'http://127.0.0.1:5175/tests/fixtures/owner.html' })
    return route.fulfill({ response })
  })
}
async function unlock(page) {
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await page.clock.fastForward(100)
}
async function openBadgeAction(page) {
  await page.getByRole('button', { name: 'Approve badge', exact: true }).click()
  await page.getByLabel('Reason and supporting context').fill('Reviewed the supporting creator evidence.')
}

for (const action of ['access', 'read', 'execute_action']) {
  test(`expiry during ${action} request preparation prevents dispatch`, async ({ page }) => {
    await setup(page)
    await page.addInitScript(() => {
      const stringify = JSON.stringify, now = Date.now.bind(Date)
      window.testOffset = 0
      Date.now = () => now() + window.testOffset
      JSON.stringify = function (value, ...args) {
        const result = stringify.call(this, value, ...args)
        if (window.expireOnAction && value?.action === window.expireOnAction) {
          window.testOffset = 6 * 60 * 1000
          window.expireOnAction = null
        }
        return result
      }
      window.confirm = () => true
    })
    let accesses = 0, reads = 0, commands = 0
    await page.route('http://127.0.0.1:5175/api/owner/control', route => { accesses++; return allow(route) })
    await page.route('http://127.0.0.1:5175/api/owner/console', route => {
      if (route.request().postDataJSON().action === 'read') reads++
      else commands++
      return route.fulfill({ json: badgeData })
    })
    await page.goto('/tests/fixtures/owner.html?section=badges')
    await unlock(page)
    await expect(page.getByText('creator', { exact: true })).toBeVisible()
    if (action === 'execute_action') await openBadgeAction(page)
    await page.evaluate(value => { window.expireOnAction = value }, action)
    if (action === 'access') await refresh(page, 'fixture.owner.refreshed')
    else if (action === 'read') await page.getByRole('button', { name: 'Refresh', exact: true }).click()
    else await page.getByRole('button', { name: 'Apply audited change' }).click()
    if (action !== 'execute_action') await page.clock.fastForward(100)
    await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
    expect(accesses).toBe(1)
    expect(reads).toBe(1)
    expect(commands).toBe(0)
  })
}

test('refresh at four minutes preserves the original deadline; explicit unlock starts a new interval', async ({ page }) => {
  await setup(page)
  let accesses = 0
  await page.route('http://127.0.0.1:5175/api/owner/control', route => { accesses++; return allow(route) })
  await page.route('http://127.0.0.1:5175/api/owner/console', overview)
  await page.goto('/tests/fixtures/owner.html')
  await unlock(page)
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  await page.clock.fastForward(4 * 60 * 1000)
  await refresh(page, 'fixture.owner.refreshed')
  await page.clock.fastForward(100)
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  expect(accesses).toBe(2)
  await page.clock.fastForward(59 * 1000)
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  await page.clock.fastForward(1000)
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  await expect(page.locator('.fv-oc-shell')).toHaveCount(0)
  await unlock(page)
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  expect(accesses).toBe(3)
  await page.clock.fastForward(4 * 60 * 1000)
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  await page.clock.fastForward(60 * 1000)
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
})

test('an expired refresh cannot dispatch even when the timer has not run', async ({ page }) => {
  await setup(page)
  let accesses = 0
  await page.route('http://127.0.0.1:5175/api/owner/control', route => { accesses++; return allow(route) })
  await page.route('http://127.0.0.1:5175/api/owner/console', overview)
  await page.goto('/tests/fixtures/owner.html')
  await unlock(page)
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  const now = await page.evaluate(() => Date.now())
  await page.clock.setSystemTime(new Date(now + 6 * 60 * 1000))
  await refresh(page, 'fixture.owner.refreshed')
  await page.clock.fastForward(100)
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  expect(accesses).toBe(1)
})

test('a late refresh response locks even if the expiry timer has not run', async ({ page }) => {
  await setup(page)
  let accesses = 0, reads = 0, pending
  await page.route('http://127.0.0.1:5175/api/owner/control', route => {
    accesses++
    if (accesses === 2) { pending = route; return }
    return allow(route)
  })
  await page.route('http://127.0.0.1:5175/api/owner/console', route => { reads++; return overview(route) })
  await page.goto('/tests/fixtures/owner.html')
  await unlock(page)
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  await page.clock.fastForward(4 * 60 * 1000)
  await refresh(page, 'fixture.owner.refreshed')
  await page.clock.fastForward(100)
  await expect.poll(() => accesses).toBe(2)
  const now = await page.evaluate(() => Date.now())
  await page.clock.setSystemTime(new Date(now + 2 * 60 * 1000))
  await allow(pending).catch(() => {})
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  expect(reads).toBe(1)
  await unlock(page)
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  expect(accesses).toBe(3)
})

test('expiry aborts a refresh, and its late denial cannot replace a newer unlock', async ({ page }) => {
  await setup(page)
  await page.addInitScript(() => {
    const originalFetch = window.fetch.bind(window)
    window.ownerAccessCalls = 0
    window.fetch = (url, options) => {
      if (url !== '/api/owner/control') return originalFetch(url, options)
      window.ownerAccessCalls++
      if (window.ownerAccessCalls === 2) return new Promise(resolve => {
        window.expiredOwnerSignal = options.signal
        window.resolveExpiredOwnerCheck = () => resolve(new Response(JSON.stringify({ code: 'NETWORK_DENIED' }), {
          status: 403, headers: { 'Content-Type': 'application/json' },
        }))
      })
      return Promise.resolve(new Response(JSON.stringify({ authorized: true, mode: 'owner-access' }), {
        status: 200, headers: { 'Content-Type': 'application/json' },
      }))
    }
  })
  await page.route('http://127.0.0.1:5175/api/owner/console', overview)
  await page.goto('/tests/fixtures/owner.html')
  await unlock(page)
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  await page.clock.fastForward(4 * 60 * 1000 + 59 * 1000)
  await refresh(page, 'fixture.owner.refreshed')
  await page.clock.fastForward(100)
  await expect.poll(() => page.evaluate(() => window.ownerAccessCalls)).toBe(2)
  await page.clock.fastForward(1000)
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  expect(await page.evaluate(() => window.expiredOwnerSignal.aborted)).toBe(true)
  await unlock(page)
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  await page.evaluate(() => window.resolveExpiredOwnerCheck())
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Network blocked' })).toHaveCount(0)
  expect(await page.evaluate(() => window.ownerAccessCalls)).toBe(3)
})

test('a backward wall-clock change does not extend the monotonic deadline', async ({ page }) => {
  await setup(page)
  await page.route('http://127.0.0.1:5175/api/owner/control', allow)
  await page.route('http://127.0.0.1:5175/api/owner/console', overview)
  await page.goto('/tests/fixtures/owner.html')
  await unlock(page)
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  await page.clock.fastForward(4 * 60 * 1000)
  const now = await page.evaluate(() => Date.now())
  await page.clock.setSystemTime(new Date(now - 60 * 60 * 1000))
  await refresh(page, 'fixture.owner.refreshed')
  await page.clock.fastForward(100)
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  await page.clock.fastForward(60 * 1000)
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
})

test('a workspace read queued before expiry cannot dispatch after expiry', async ({ page }) => {
  await setup(page)
  let reads = 0
  await page.route('http://127.0.0.1:5175/api/owner/control', allow)
  await page.route('http://127.0.0.1:5175/api/owner/console', route => { reads++; return overview(route) })
  await page.goto('/tests/fixtures/owner.html')
  await unlock(page)
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Refresh', exact: true }).click()
  const now = await page.evaluate(() => Date.now())
  await page.clock.setSystemTime(new Date(now + 6 * 60 * 1000))
  await page.clock.fastForward(100)
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  expect(reads).toBe(1)
})

test('a workspace response arriving after expiry cannot display records', async ({ page }) => {
  await setup(page)
  let reads = 0, pending
  await page.route('http://127.0.0.1:5175/api/owner/control', allow)
  await page.route('http://127.0.0.1:5175/api/owner/console', route => {
    reads++
    if (reads === 1) return overview(route)
    pending = route
  })
  await page.goto('/tests/fixtures/owner.html')
  await unlock(page)
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Refresh', exact: true }).click()
  await page.clock.fastForward(100)
  await expect.poll(() => reads).toBe(2)
  const now = await page.evaluate(() => Date.now())
  await page.clock.setSystemTime(new Date(now + 6 * 60 * 1000))
  await pending.fulfill({ json: { authorized: true, users: 98765, live: 0 } }).catch(() => {})
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  await expect(page.getByText('98,765', { exact: true })).toHaveCount(0)
})

test('a workspace body resolving after expiry is rejected even if headers arrived earlier', async ({ page }) => {
  await setup(page)
  await page.addInitScript(() => {
    const originalFetch = window.fetch.bind(window)
    let reads = 0
    window.fetch = (url, options) => {
      if (url === '/api/owner/console' && ++reads === 2) return Promise.resolve({
        ok: true, status: 200, headers: new Headers({ 'Content-Type': 'application/json' }),
        json: () => new Promise(resolve => {
          window.finishReadBody = () => resolve({ authorized: true, users: 98765, live: 0 })
        }),
      })
      return originalFetch(url, options)
    }
  })
  await page.route('http://127.0.0.1:5175/api/owner/control', allow)
  await page.route('http://127.0.0.1:5175/api/owner/console', overview)
  await page.goto('/tests/fixtures/owner.html')
  await unlock(page)
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Refresh', exact: true }).click()
  await page.clock.fastForward(100)
  await expect.poll(() => page.evaluate(() => Boolean(window.finishReadBody))).toBe(true)
  const now = await page.evaluate(() => Date.now())
  await page.clock.setSystemTime(new Date(now + 6 * 60 * 1000))
  await page.evaluate(() => window.finishReadBody())
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  await expect(page.getByText('98,765', { exact: true })).toHaveCount(0)
})

test('an abort-insensitive old workspace read cannot cross unmount and a fresh unlock', async ({ page }) => {
  await setup(page)
  await page.addInitScript(() => {
    const originalFetch = window.fetch.bind(window)
    let reads = 0
    window.fetch = (url, options) => {
      if (url === '/api/owner/console' && ++reads === 2) return new Promise(resolve => {
        window.oldReadSignal = options.signal
        window.finishOldRead = () => resolve(new Response(JSON.stringify({ authorized: true, users: 98765, live: 0 }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }))
      })
      return originalFetch(url, options)
    }
  })
  await page.route('http://127.0.0.1:5175/api/owner/control', allow)
  await page.route('http://127.0.0.1:5175/api/owner/console', overview)
  await page.goto('/tests/fixtures/owner.html')
  await unlock(page)
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Refresh', exact: true }).click()
  await page.clock.fastForward(100)
  await expect.poll(() => page.evaluate(() => Boolean(window.finishOldRead))).toBe(true)
  await page.getByRole('button', { name: 'Lock', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  expect(await page.evaluate(() => window.oldReadSignal.aborted)).toBe(true)
  await unlock(page)
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  await page.evaluate(() => window.finishOldRead())
  await expect(page.getByText('98,765', { exact: true })).toHaveCount(0)
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
})

test('an expired action cannot dispatch, including expiry during confirmation', async ({ page }) => {
  await setup(page)
  await page.route('http://127.0.0.1:5175/api/owner/control', allow)
  let actions = 0
  await page.route('http://127.0.0.1:5175/api/owner/console', route => {
    if (route.request().postDataJSON().action !== 'read') actions++
    return route.fulfill({ json: badgeData })
  })
  await page.goto('/tests/fixtures/owner.html?section=badges')
  await unlock(page)
  await openBadgeAction(page)
  // Model expiry while the blocking confirmation dialog is open, before fetch.
  await page.evaluate(() => {
    window.confirm = () => { const now = Date.now.bind(Date); Date.now = () => now() + 6 * 60 * 1000; return true }
  })
  await page.getByRole('button', { name: 'Apply audited change' }).click()
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  expect(actions).toBe(0)
})

test('an already-expired action cannot even open the confirmation dialog', async ({ page }) => {
  await setup(page)
  let actions = 0
  await page.route('http://127.0.0.1:5175/api/owner/control', allow)
  await page.route('http://127.0.0.1:5175/api/owner/console', route => {
    if (route.request().postDataJSON().action !== 'read') actions++
    return route.fulfill({ json: badgeData })
  })
  await page.goto('/tests/fixtures/owner.html?section=badges')
  await unlock(page)
  await openBadgeAction(page)
  const now = await page.evaluate(() => Date.now())
  await page.clock.setSystemTime(new Date(now + 6 * 60 * 1000))
  let confirmations = 0
  page.on('dialog', dialog => { confirmations++; return dialog.dismiss() })
  await page.getByRole('button', { name: 'Apply audited change' }).click()
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  expect(confirmations).toBe(0)
  expect(actions).toBe(0)
})

test('a late action response locks even if the expiry timer has not run', async ({ page }) => {
  await setup(page)
  let pending
  page.on('dialog', dialog => dialog.accept())
  await page.route('http://127.0.0.1:5175/api/owner/control', allow)
  await page.route('http://127.0.0.1:5175/api/owner/console', route => {
    if (route.request().postDataJSON().action === 'execute_action') { pending = route; return }
    return route.fulfill({ json: badgeData })
  })
  await page.goto('/tests/fixtures/owner.html?section=badges')
  await unlock(page)
  await openBadgeAction(page)
  await page.getByRole('button', { name: 'Apply audited change' }).click()
  await expect.poll(() => Boolean(pending)).toBe(true)
  const now = await page.evaluate(() => Date.now())
  await page.clock.setSystemTime(new Date(now + 6 * 60 * 1000))
  await pending.fulfill({ json: { authorized: true, applied: true, recorded: true,
    auditId: '99999999-9999-4999-8999-999999999999', operation:'approve_badge', targetId:badgeData.items[0].user_id, message: 'Late action result' } }).catch(() => {})
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  await expect(page.getByText('Late action result')).toHaveCount(0)
})

test('a late audited action response is discarded; an abort does not imply rollback', async ({ page }) => {
  await setup(page)
  await page.addInitScript(() => {
    const originalFetch = window.fetch.bind(window)
    window.fetch = (url, options) => {
      if (url === '/api/owner/console' && JSON.parse(options.body).action === 'execute_action') {
        return new Promise(resolve => {
          window.actionSignal = options.signal
          window.finishAction = () => resolve(new Response(JSON.stringify({ authorized: true, applied: true, recorded: true,
            auditId: '99999999-9999-4999-8999-999999999999', ...JSON.parse(options.body), message: 'Late action result' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }))
        })
      }
      return originalFetch(url, options)
    }
  })
  page.on('dialog', dialog => dialog.accept())
  await page.route('http://127.0.0.1:5175/api/owner/control', allow)
  await page.route('http://127.0.0.1:5175/api/owner/console', route => route.fulfill({ json: badgeData }))
  await page.goto('/tests/fixtures/owner.html?section=badges')
  await unlock(page)
  await openBadgeAction(page)
  await page.getByRole('button', { name: 'Apply audited change' }).click()
  await expect.poll(() => page.evaluate(() => Boolean(window.finishAction))).toBe(true)
  await page.clock.fastForward(5 * 60 * 1000)
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  expect(await page.evaluate(() => window.actionSignal.aborted)).toBe(true)
  await unlock(page)
  await expect(page.getByText('creator', { exact: true })).toBeVisible()
  await page.evaluate(() => window.finishAction())
  await expect(page.getByText('Late action result')).toHaveCount(0)
  await expect(page.getByText('Applied and recorded.', { exact: false })).toHaveCount(0)
})

test('an early timer is rearmed to the original deadline', async ({ page }) => {
  await setup(page)
  await page.addInitScript(() => {
    const original = window.setTimeout.bind(window)
    window.earlyOwnerTimerFired = 0
    let adjusted = false
    window.setTimeout = (fn, delay, ...args) => {
      if (!adjusted && typeof delay === 'number' && delay > 290000 && delay <= 300000) {
        adjusted = true
        return original(() => { window.earlyOwnerTimerFired++; fn() }, delay - 1000, ...args)
      }
      return original(fn, delay, ...args)
    }
  })
  await page.route('http://127.0.0.1:5175/api/owner/control', allow)
  await page.route('http://127.0.0.1:5175/api/owner/console', overview)
  await page.goto('/tests/fixtures/owner.html')
  await unlock(page)
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  await page.clock.fastForward(4 * 60 * 1000 + 59 * 1000 + 500)
  expect(await page.evaluate(() => window.earlyOwnerTimerFired)).toBe(1)
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  await page.clock.fastForward(2000)
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
})

test('expiry between render and DOM insertion is caught in the commit before the next frame', async ({ page }) => {
  await setup(page, false)
  await page.addInitScript(() => {
    const nativeNow = Date.now.bind(Date), nativePerformanceNow = performance.now.bind(performance)
    window.testOffset = 0
    Date.now = () => nativeNow() + window.testOffset
    Object.defineProperty(performance, 'now', { value: () => nativePerformanceNow() + window.testOffset })
    const append = Node.prototype.appendChild
    Node.prototype.appendChild = function (child) {
      if (this.isConnected && child.textContent?.includes('98,765') && !window.expiredInsertion) {
        window.testOffset = 6 * 60 * 1000
        window.expiredInsertion = true
        requestAnimationFrame(() => { window.privateAtNextFrame = document.body.textContent.includes('98,765') })
      }
      return append.call(this, child)
    }
  })
  await page.route('http://127.0.0.1:5175/api/owner/control', allow)
  let reads = 0
  await page.route('http://127.0.0.1:5175/api/owner/console', route => route.fulfill({ json: {
    authorized: true, users: ++reads === 1 ? 1 : 98765, live: 0,
  } }))
  await page.goto('/tests/fixtures/owner.html')
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Refresh', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  expect(await page.evaluate(() => window.expiredInsertion)).toBe(true)
  await expect.poll(() => page.evaluate(() => window.privateAtNextFrame)).toBe(false)
  await expect(page.getByText('98,765', { exact: true })).toHaveCount(0)
})

test('an expiry lock stays closed on reload and through token refresh', async ({ page }) => {
  await setup(page)
  let accesses = 0
  await page.route('http://127.0.0.1:5175/api/owner/control', route => { accesses++; return allow(route) })
  await page.route('http://127.0.0.1:5175/api/owner/console', overview)
  await page.goto('/tests/fixtures/owner.html')
  await unlock(page)
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  await page.clock.fastForward(5 * 60 * 1000)
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  await refresh(page, 'fixture.owner.refreshed')
  await page.clock.fastForward(200)
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  expect(accesses).toBe(1)
})

test('hiding clears the old deadline; a visible explicit unlock gets a fresh interval', async ({ page }) => {
  await setup(page)
  await page.addInitScript(() => {
    let state = 'visible'
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state })
    window.setOwnerTestVisibility = value => { state = value; document.dispatchEvent(new Event('visibilitychange')) }
  })
  let accesses = 0
  await page.route('http://127.0.0.1:5175/api/owner/control', route => { accesses++; return allow(route) })
  await page.route('http://127.0.0.1:5175/api/owner/console', overview)
  await page.goto('/tests/fixtures/owner.html')
  await unlock(page)
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  await page.clock.fastForward(4 * 60 * 1000 + 50 * 1000)
  await page.evaluate(() => window.setOwnerTestVisibility('hidden'))
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  await page.evaluate(() => window.setOwnerTestVisibility('visible'))
  await unlock(page)
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  await page.clock.fastForward(60 * 1000)
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  expect(accesses).toBe(2)
})
