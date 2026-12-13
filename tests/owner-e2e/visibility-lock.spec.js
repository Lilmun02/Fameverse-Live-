/* global document, window */
import { expect, test } from '@playwright/test'

async function simulateVisibility(page, initial = 'visible') {
  await page.addInitScript((initialState) => {
    let state = initialState
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state })
    window.setOwnerTestVisibility = (next) => {
      state = next
      document.dispatchEvent(new Event('visibilitychange'))
    }
  }, initial)
  await page.route('https://**/*', route => route.abort())
}

const allow = route => route.fulfill({ json: { authorized: true, mode: 'owner-access' } })
const overview = route => route.fulfill({ json: { authorized: true, users: 1, live: 0 } })
const visibility = (page, state) => page.evaluate(value => window.setOwnerTestVisibility(value), state)

test('an initially hidden tab remains locked until a visible retry performs a fresh check', async ({ page }) => {
  await simulateVisibility(page, 'hidden')
  let accesses = 0, reads = 0
  await page.route('**/api/owner/control', route => { accesses++; return allow(route) })
  await page.route('**/api/owner/console', route => { reads++; return overview(route) })
  await page.goto('/tests/fixtures/owner.html')
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await page.waitForTimeout(200)
  expect(accesses).toBe(0)
  expect(reads).toBe(0)
  await visibility(page, 'visible')
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  expect(accesses).toBe(1)
  expect(reads).toBe(1)
})

test('an access response arriving while hidden never starts a protected read', async ({ page }) => {
  await simulateVisibility(page)
  let accesses = 0, reads = 0, firstRoute
  await page.route('**/api/owner/control', route => { accesses++; firstRoute = route })
  await page.route('**/api/owner/console', route => { reads++; return overview(route) })
  await page.goto('/tests/fixtures/owner.html')
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await expect.poll(() => accesses).toBe(1)
  await visibility(page, 'hidden')
  await allow(firstRoute).catch(() => {})
  await page.waitForTimeout(200)
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  await expect(page.locator('.fv-oc-shell')).toHaveCount(0)
  expect(reads).toBe(0)
})

test('hiding during an in-flight check cannot mount data, even after the tab returns', async ({ page }) => {
  await simulateVisibility(page)
  let accesses = 0, reads = 0, firstRoute
  await page.route('**/api/owner/control', route => {
    accesses++
    if (accesses === 1) { firstRoute = route; return }
    return allow(route)
  })
  await page.route('**/api/owner/console', route => { reads++; return overview(route) })
  await page.goto('/tests/fixtures/owner.html')
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await expect.poll(() => accesses).toBe(1)
  await visibility(page, 'hidden')
  await visibility(page, 'visible')
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  await allow(firstRoute).catch(() => {})
  await page.waitForTimeout(200)
  await expect(page.locator('.fv-oc-shell')).toHaveCount(0)
  expect(reads).toBe(0)
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  expect(accesses).toBe(2)
  expect(reads).toBe(1)
})

test('hiding an open dashboard clears it and requires a new access check', async ({ page }) => {
  await simulateVisibility(page)
  let accesses = 0, reads = 0
  await page.route('**/api/owner/control', route => { accesses++; return allow(route) })
  await page.route('**/api/owner/console', route => { reads++; return overview(route) })
  await page.goto('/tests/fixtures/owner.html')
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  await visibility(page, 'hidden')
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  await expect(page.locator('.fv-oc-shell')).toHaveCount(0)
  await visibility(page, 'visible')
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  expect(accesses).toBe(2)
  expect(reads).toBe(2)
})

test('token refresh cannot silently reopen a locked dashboard', async ({ page }) => {
  await simulateVisibility(page)
  const tokens = []
  await page.route('**/api/owner/control', route => {
    tokens.push(route.request().headers().authorization)
    return allow(route)
  })
  await page.route('**/api/owner/console', overview)
  await page.goto('/tests/fixtures/owner.html')
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Lock', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  await page.evaluate(() => window.setOwnerTestToken('fixture.owner.refreshed'))
  await page.waitForTimeout(200)
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  expect(tokens).toEqual(['Bearer fixture.owner.token'])
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  expect(tokens).toEqual(['Bearer fixture.owner.token', 'Bearer fixture.owner.refreshed'])
})

test('a fresh denial after a visibility lock never reopens protected data', async ({ page }) => {
  await simulateVisibility(page)
  let accesses = 0, reads = 0
  await page.route('**/api/owner/control', route => {
    accesses++
    return accesses === 1 ? allow(route) : route.fulfill({
      status: 403, json: { error: 'Owner network not approved', code: 'NETWORK_DENIED' },
    })
  })
  await page.route('**/api/owner/console', route => { reads++; return overview(route) })
  await page.goto('/tests/fixtures/owner.html')
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  await visibility(page, 'hidden')
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  await visibility(page, 'visible')
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await expect(page.getByRole('heading', { name: 'Network blocked' })).toBeVisible()
  await expect(page.locator('.fv-oc-shell')).toHaveCount(0)
  expect(accesses).toBe(2)
  expect(reads).toBe(1)
})

test('the five-minute lock still requires a fresh access check', async ({ page }) => {
  await page.clock.install()
  await simulateVisibility(page)
  let accesses = 0
  await page.route('**/api/owner/control', route => { accesses++; return allow(route) })
  await page.route('**/api/owner/console', overview)
  await page.goto('/tests/fixtures/owner.html')
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await page.clock.fastForward(100)
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  await page.clock.fastForward(5 * 60 * 1000)
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  await expect(page.locator('.fv-oc-shell')).toHaveCount(0)
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await page.clock.fastForward(100)
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  expect(accesses).toBe(2)
})

test('a late old access response cannot overwrite a newer verified retry', async ({ page }) => {
  await simulateVisibility(page)
  await page.addInitScript(() => {
    const originalFetch = window.fetch.bind(window)
    window.ownerTestAccesses = 0
    window.fetch = (url, options) => {
      if (url !== '/api/owner/control') return originalFetch(url, options)
      window.ownerTestAccesses++
      if (window.ownerTestAccesses === 1) {
        return new Promise(resolve => {
          window.resolveOldOwnerAccess = () => resolve(new Response(
            JSON.stringify({ error: 'Owner network not approved', code: 'NETWORK_DENIED' }),
            { status: 403, headers: { 'Content-Type': 'application/json' } },
          ))
        })
      }
      return Promise.resolve(new Response(JSON.stringify({ authorized: true, mode: 'owner-access' }), {
        status: 200, headers: { 'Content-Type': 'application/json' },
      }))
    }
  })
  let reads = 0
  await page.route('**/api/owner/console', route => { reads++; return overview(route) })
  await page.goto('/tests/fixtures/owner.html')
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await expect.poll(() => page.evaluate(() => window.ownerTestAccesses)).toBe(1)
  await visibility(page, 'hidden')
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  await visibility(page, 'visible')
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  await page.evaluate(() => window.resolveOldOwnerAccess())
  await page.waitForTimeout(100)
  await expect(page.getByText('Public profiles', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Network blocked' })).toHaveCount(0)
  expect(await page.evaluate(() => window.ownerTestAccesses)).toBe(2)
  expect(reads).toBe(1)
})
