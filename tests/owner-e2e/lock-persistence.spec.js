/* global document, window */
import { expect, test } from '@playwright/test'

async function setup(page) {
  await page.addInitScript(() => {
    let state = 'visible'
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state })
    window.setOwnerTestVisibility = value => { state = value; document.dispatchEvent(new Event('visibilitychange')) }
  })
  await page.route('https://**/*', route => route.abort())
  await page.route('**/owner', async route => {
    const url = new URL('/tests/fixtures/owner.html', route.request().url()).toString()
    const response = await route.fetch({ url })
    return route.fulfill({ response })
  })
}

const overview = route => route.fulfill({ json: { authorized: true, users: 1, live: 0 } })

// No persistent marker existed in the old version. This also represents an
// upgraded tab with no stored indication that it was previously locked.
test('a first mount with no old lock marker stays closed until an explicit fresh check', async ({ page }) => {
  await setup(page)
  await page.addInitScript(() => window.sessionStorage.removeItem('fameverse-owner-privacy-lock'))
  let accesses = 0, reads = 0
  await page.route('**/api/owner/control', route => {
    accesses++
    return route.fulfill({ json: { authorized: true, mode: 'owner-access' } })
  })
  await page.route('**/api/owner/console', route => { reads++; return overview(route) })
  await page.goto('/tests/fixtures/owner.html')
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  await page.waitForTimeout(200)
  expect(accesses).toBe(0)
  expect(reads).toBe(0)
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  expect(accesses).toBe(1)
  expect(reads).toBe(1)
})

for (const method of ['manual', 'hidden']) {
  test(`${method} lock survives same-tab reload and needs an explicit fresh retry`, async ({ page }) => {
    await setup(page)
    let accesses = 0, reads = 0
    await page.route('**/api/owner/control', route => {
      accesses++
      return route.fulfill({ json: { authorized: true, mode: 'owner-access' } })
    })
    await page.route('**/api/owner/console', route => { reads++; return overview(route) })
    await page.goto('/tests/fixtures/owner.html')
    await page.getByRole('button', { name: 'Unlock secure access' }).click()
    await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
    if (method === 'manual') {
      await page.getByRole('button', { name: 'Lock', exact: true }).click()
    } else {
      await page.evaluate(() => window.setOwnerTestVisibility('hidden'))
      await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
      await page.evaluate(() => window.setOwnerTestVisibility('visible'))
    }
    await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
    await page.reload({ waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
    await page.waitForTimeout(200)
    await expect(page.locator('.fv-oc-shell')).toHaveCount(0)
    expect(accesses).toBe(1)
    expect(reads).toBe(1)
    await page.getByRole('button', { name: 'Unlock secure access' }).click()
    await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
    expect(accesses).toBe(2)
    expect(reads).toBe(2)
  })
}

test('locking and retry do not depend on browser session storage', async ({ page }) => {
  await setup(page)
  await page.addInitScript(() => Object.defineProperty(window, 'sessionStorage', {
    configurable: true, get: () => { throw new Error('storage blocked') },
  }))
  let accesses = 0
  await page.route('**/api/owner/control', route => {
    accesses++
    return route.fulfill({ json: { authorized: true, mode: 'owner-access' } })
  })
  await page.route('**/api/owner/console', overview)
  await page.goto('/tests/fixtures/owner.html')
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  expect(accesses).toBe(0)
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  expect(accesses).toBe(1)
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  expect(accesses).toBe(2)
})

test('interrupted and denied retries keep the next reload locked', async ({ page }) => {
  await setup(page)
  let accesses = 0, reads = 0
  await page.route('**/api/owner/control', route => {
    accesses++
    if (accesses === 2) return
    if (accesses === 3) return route.fulfill({ status: 403, json: { code: 'NETWORK_DENIED' } })
    return route.fulfill({ json: { authorized: true, mode: 'owner-access' } })
  })
  await page.route('**/api/owner/console', route => { reads++; return overview(route) })
  await page.goto('/tests/fixtures/owner.html')
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Lock', exact: true }).click()
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await expect.poll(() => accesses).toBe(2)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  await page.waitForTimeout(200)
  expect(accesses).toBe(2)
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await expect(page.getByRole('heading', { name: 'Network blocked' })).toBeVisible()
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  expect(accesses).toBe(3)
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  expect(accesses).toBe(4)
  expect(reads).toBe(2)
})

test('reloading an open owner workspace requires a fresh visible retry', async ({ page }) => {
  await setup(page)
  let accesses = 0
  await page.route('**/api/owner/control', route => {
    accesses++
    return route.fulfill({ json: { authorized: true, mode: 'owner-access' } })
  })
  await page.route('**/api/owner/console', overview)
  await page.goto('/tests/fixtures/owner.html')
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  expect(accesses).toBe(1)
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  expect(accesses).toBe(2)
})

for (const failure of ['network-denied', 'denied', 'non-json', 'network-error', 'timeout']) {
  test(`a token refresh after a ${failure} unlock cannot reopen without another explicit unlock`, async ({ page }) => {
    await page.clock.install()
    await setup(page)
    let accesses = 0, reads = 0
    await page.route('**/api/owner/control', route => {
      accesses++
      if (accesses === 1 && failure === 'timeout') return
      if (accesses === 1 && failure === 'network-denied') return route.fulfill({ status: 403, json: { code: 'NETWORK_DENIED' } })
      if (accesses === 1 && failure === 'denied') return route.fulfill({ status: 403, json: { error: 'Denied' } })
      if (accesses === 1 && failure === 'non-json') return route.fulfill({ status: 503, contentType: 'text/plain', body: 'Unavailable' })
      if (accesses === 1 && failure === 'network-error') return route.abort()
      return route.fulfill({ json: { authorized: true, mode: 'owner-access' } })
    })
    await page.route('**/api/owner/console', route => { reads++; return overview(route) })
    await page.goto('/tests/fixtures/owner.html')
    await page.getByRole('button', { name: 'Unlock secure access' }).click()
    await page.clock.fastForward(100)
    await expect.poll(() => accesses).toBe(1)
    if (failure === 'timeout') await page.clock.fastForward(10000)
    const heading = failure === 'network-denied' ? 'Network blocked' : failure === 'denied' ? 'Access denied' : 'Access unavailable'
    await expect(page.getByRole('heading', { name: heading })).toBeVisible()
    await page.evaluate(() => window.setOwnerTestToken('fixture.owner.refreshed'))
    await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
    await page.clock.fastForward(200)
    expect(accesses).toBe(1)
    expect(reads).toBe(0)
    await page.getByRole('button', { name: 'Unlock secure access' }).click()
    await page.clock.fastForward(100)
    await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
    expect(accesses).toBe(2)
    expect(reads).toBe(1)
  })
}

for (const change of ['session loss', 'profile loss', 'account switch']) {
  test(`${change} requires an explicit unlock for the restored or changed owner`, async ({ page }) => {
    await setup(page)
    let accesses = 0, reads = 0
    await page.route('**/api/owner/control', route => {
      accesses++
      return route.fulfill({ json: { authorized: true, mode: 'owner-access' } })
    })
    await page.route('**/api/owner/console', route => { reads++; return overview(route) })
    await page.goto('/tests/fixtures/owner.html')
    await page.getByRole('button', { name: 'Unlock secure access' }).click()
    await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
    if (change === 'session loss') {
      await page.evaluate(() => window.setOwnerTestAccount(null, null))
      await expect(page.getByRole('heading', { name: 'Sign in to Fameverse' })).toBeVisible()
    } else if (change === 'profile loss') {
      await page.evaluate(() => window.setOwnerTestAccount({ user: { id: '11111111-1111-4111-8111-111111111111' }, access_token: 'fixture.owner.token' }, null))
      await expect(page.getByRole('heading', { name: 'Checking your Fameverse account…' })).toBeVisible()
    }
    const id = change === 'account switch' ? '22222222-2222-4222-8222-222222222222' : '11111111-1111-4111-8111-111111111111'
    await page.evaluate(value => window.setOwnerTestAccount({ user: { id: value }, access_token: 'fixture.owner.token' }, { account_role: 'owner' }), id)
    await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
    await page.waitForTimeout(200)
    await expect(page.locator('.fv-oc-shell')).toHaveCount(0)
    expect(accesses).toBe(1)
    expect(reads).toBe(1)
    await page.getByRole('button', { name: 'Unlock secure access' }).click()
    await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
    expect(accesses).toBe(2)
    expect(reads).toBe(2)
  })
}

test('refresh while a denial body is pending cannot start a new access check', async ({ page }) => {
  await setup(page)
  await page.addInitScript(() => {
    const originalFetch = window.fetch.bind(window)
    window.ownerAccessCalls = 0
    window.ownerDenialBodyPending = false
    window.fetch = (url, options) => {
      if (url !== '/api/owner/control') return originalFetch(url, options)
      window.ownerAccessCalls++
      if (window.ownerAccessCalls === 1) return Promise.resolve({
        status: 403, ok: false, headers: new Headers({ 'Content-Type': 'application/json' }),
        json: () => new Promise(resolve => {
          window.ownerDenialBodyPending = true
          window.resolveOwnerDenial = () => resolve({ code: 'NETWORK_DENIED' })
        }),
      })
      return Promise.resolve(new Response(JSON.stringify({ authorized: true, mode: 'owner-access' }), {
        status: 200, headers: { 'Content-Type': 'application/json' },
      }))
    }
  })
  let reads = 0
  await page.route('**/api/owner/console', route => { reads++; return overview(route) })
  await page.goto('/tests/fixtures/owner.html')
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await expect.poll(() => page.evaluate(() => window.ownerDenialBodyPending)).toBe(true)
  await page.evaluate(() => window.setOwnerTestToken('fixture.owner.refreshed'))
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  await page.evaluate(() => window.resolveOwnerDenial())
  await page.waitForTimeout(200)
  expect(await page.evaluate(() => window.ownerAccessCalls)).toBe(1)
  expect(reads).toBe(0)
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => window.ownerAccessCalls)).toBe(2)
  expect(reads).toBe(1)
})

test('batched sign-out and same-token restoration remounts the web owner gate locked', async ({ page }) => {
  await setup(page)
  let accesses = 0, reads = 0
  await page.route('**/api/owner/control', route => {
    accesses++
    return route.fulfill({ json: { authorized: true, mode: 'owner-access' } })
  })
  await page.route('**/api/owner/console', route => { reads++; return overview(route) })
  await page.goto('/tests/fixtures/owner.html')
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  await page.evaluate(() => {
    window.setOwnerTestAccount(null, null)
    window.emitOwnerTestAuthEvent('SIGNED_OUT')
    window.emitOwnerTestAuthEvent('SIGNED_IN', 'fixture.owner.token')
    window.setOwnerTestAccount({ user: { id: '11111111-1111-4111-8111-111111111111' }, access_token: 'fixture.owner.token' }, { account_role: 'owner' })
  })
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  await page.waitForTimeout(200)
  await expect(page.locator('.fv-oc-shell')).toHaveCount(0)
  expect(accesses).toBe(1)
  expect(reads).toBe(1)
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  expect(accesses).toBe(2)
  expect(reads).toBe(2)
})

test('a same-task refresh and old successful response cannot reopen a pending unlock', async ({ page }) => {
  await setup(page)
  await page.addInitScript(() => {
    const originalFetch = window.fetch.bind(window)
    window.ownerAccessCalls = 0
    window.fetch = (url, options) => {
      if (url !== '/api/owner/control') return originalFetch(url, options)
      window.ownerAccessCalls++
      const success = () => new Response(JSON.stringify({ authorized: true, mode: 'owner-access' }), {
        status: 200, headers: { 'Content-Type': 'application/json' },
      })
      if (window.ownerAccessCalls === 1) return new Promise(resolve => { window.resolveOwnerSuccess = () => resolve(success()) })
      return Promise.resolve(success())
    }
  })
  let reads = 0
  await page.route('**/api/owner/console', route => { reads++; return overview(route) })
  await page.goto('/tests/fixtures/owner.html')
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await expect.poll(() => page.evaluate(() => window.ownerAccessCalls)).toBe(1)
  await page.evaluate(() => {
    window.emitOwnerTestAuthEvent('TOKEN_REFRESHED', 'fixture.owner.refreshed')
    window.setOwnerTestToken('fixture.owner.refreshed')
    window.resolveOwnerSuccess()
  })
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  await page.waitForTimeout(200)
  expect(await page.evaluate(() => window.ownerAccessCalls)).toBe(1)
  expect(reads).toBe(0)
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => window.ownerAccessCalls)).toBe(2)
  expect(reads).toBe(1)
})

test('two refreshes before a scheduled check require a new unlock', async ({ page }) => {
  await page.clock.install()
  await setup(page)
  let accesses = 0, reads = 0
  await page.route('**/api/owner/control', route => {
    accesses++
    return route.fulfill({ json: { authorized: true, mode: 'owner-access' } })
  })
  await page.route('**/api/owner/console', route => { reads++; return overview(route) })
  await page.goto('/tests/fixtures/owner.html')
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await page.clock.fastForward(100)
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  await page.evaluate(() => {
    window.emitOwnerTestAuthEvent('TOKEN_REFRESHED', 'fixture.owner.refresh-one')
    window.setOwnerTestToken('fixture.owner.refresh-one')
  })
  await expect(page.getByRole('heading', { name: 'Checking account and IP…' })).toBeVisible()
  await page.evaluate(() => {
    window.emitOwnerTestAuthEvent('TOKEN_REFRESHED', 'fixture.owner.refresh-two')
    window.setOwnerTestToken('fixture.owner.refresh-two')
  })
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  await page.clock.fastForward(200)
  expect(accesses).toBe(1)
  expect(reads).toBe(1)
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await page.clock.fastForward(100)
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  expect(accesses).toBe(2)
  expect(reads).toBe(2)
})

test('an owner session missing its access token displays an actionable unavailable state', async ({ page }) => {
  await setup(page)
  await page.route('**/api/owner/control', route => route.fulfill({ json: { authorized: true, mode: 'owner-access' } }))
  await page.route('**/api/owner/console', overview)
  await page.goto('/tests/fixtures/owner.html')
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  await page.evaluate(() => window.setOwnerTestToken(null))
  await expect(page.getByRole('heading', { name: 'Session unavailable' })).toBeVisible()
  await expect(page.locator('.fv-oc-shell')).toHaveCount(0)
})
