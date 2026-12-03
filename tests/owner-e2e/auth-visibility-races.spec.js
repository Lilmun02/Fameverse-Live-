/* global document, window, Event, Response */
import { expect, test } from '@playwright/test'

const origin = 'http://127.0.0.1:5175'
const ownerId = '11111111-1111-4111-8111-111111111111'
const otherId = '33333333-3333-4333-8333-333333333333'
const tokenA = 'fixture.owner.token'
const tokenB = 'fixture.owner.next'

async function setup(page, { hold = [], initial = false, clock = false, signedout = false } = {}) {
  if (clock) await page.clock.install()
  await page.addInitScript(held => {
    let visibility = 'visible'
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility })
    window.setOwnerTestVisibility = value => { visibility = value; document.dispatchEvent(new Event('visibilitychange')) }
    window.setOwnerRawVisibility = value => { visibility = value }
    const add = document.addEventListener.bind(document)
    window.visibilityCallbacks = []
    document.addEventListener = (type, callback, ...args) => {
      if (type === 'visibilitychange') window.visibilityCallbacks.push(callback)
      return add(type, callback, ...args)
    }
    window.ownerMock = { accesses: [], reads: [], commands: [], confirmations: 0, pending: {} }
    const response = value => new Response(JSON.stringify(value), { headers: { 'Content-Type': 'application/json' } })
    const badge = { authorized: true, items: [{ user_id: '22222222-2222-4222-8222-222222222222', username: 'creator' }],
      controls: { mode: 'restricted-execution', executable: ['approve_badge'] } }
    const originalFetch = window.fetch.bind(window)
    window.confirm = () => { window.ownerMock.confirmations++; return true }
    window.fetch = (url, options) => {
      if (url === '/api/owner/control') {
        const number = window.ownerMock.accesses.length + 1
        window.ownerMock.accesses.push({ token: options.headers.Authorization, signal: options.signal })
        if (held.includes(number)) return new Promise(resolve => {
          window.ownerMock.pending[number] = () => resolve(response({ authorized: true, mode: 'owner-access' }))
        })
        return Promise.resolve(response({ authorized: true, mode: 'owner-access' }))
      }
      if (url === '/api/owner/console') {
        const command = JSON.parse(options.body)
        const action = command.action
        if (action === 'read') {
          window.ownerMock.reads.push(options.headers.Authorization)
          return Promise.resolve(response(badge))
        }
        window.ownerMock.commands.push(options.headers.Authorization)
        return Promise.resolve(response({ authorized: true, applied: true, recorded: true,
          auditId: '99999999-9999-4999-8999-999999999999', operation:command.operation,
          targetId:command.targetId, message: 'Applied' }))
      }
      return originalFetch(url, options)
    }
  }, hold)
  // Only the loopback fixture may load; owner calls are mocked in-page and
  // every other API or external destination is aborted.
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    return url.origin === origin && !url.pathname.startsWith('/api/') ? route.continue() : route.abort()
  })
  await page.goto('/tests/fixtures/owner.html?section=badges' + (initial ? '&initial=1' : '') + (signedout ? '&signedout=1' : ''))
}

const count = (page, field) => page.evaluate(name => window.ownerMock[name].length, field)
const waitAccess = (page, n) => expect.poll(() => count(page, 'accesses')).toBe(n)
const waitRead = (page, n) => expect.poll(() => count(page, 'reads')).toBe(n)
const release = (page, n) => page.evaluate(number => window.ownerMock.pending[number](), n)
const locked = page => expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
const checking = page => expect(page.getByRole('heading', { name: 'Checking account and IP…' })).toBeVisible()
const privateData = page => expect(page.getByText('creator', { exact: true })).toBeVisible()
async function unlock(page, clock = false) {
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  if (clock) await page.clock.fastForward(100)
}
async function openAction(page) {
  await page.getByRole('button', { name: 'Approve badge', exact: true }).click()
  await page.getByLabel('Reason and supporting context').fill('Reviewed the supporting creator evidence.')
}
async function assertNoDispatch(page) {
  expect(await page.evaluate(() => ({ confirms: window.ownerMock.confirmations, commands: window.ownerMock.commands.length })))
    .toEqual({ confirms: 0, commands: 0 })
}
async function settle(page) { await page.waitForTimeout(300) }

// The old access effect has cleaned up by the time the mismatch render commits.
test('hidden then visible during a refresh/account mismatch requires explicit unlock', async ({ page }) => {
  await setup(page, { hold: [2], initial: true })
  await unlock(page)
  await privateData(page)
  await page.evaluate(() => {
    window.emitOwnerTestAuthEvent('TOKEN_REFRESHED', 'fixture.owner.next')
    window.setOwnerTestToken('fixture.owner.token')
  })
  await checking(page)
  await page.evaluate(() => window.setOwnerTestVisibility('hidden'))
  await locked(page)
  await page.evaluate(() => window.setOwnerTestVisibility('visible'))
  await page.evaluate(() => window.setOwnerTestToken('fixture.owner.next'))
  await locked(page)
  await settle(page)
  expect(await count(page, 'accesses')).toBe(1)
  expect(await count(page, 'reads')).toBe(1)
  await expect(page.getByText('creator', { exact: true })).toHaveCount(0)
  await unlock(page)
  await waitAccess(page, 2)
  await checking(page)
  expect(await count(page, 'reads')).toBe(1)
  await release(page, 2)
  await privateData(page)
  await waitRead(page, 2)
})

test('a hidden mismatch aborts held refresh; its late response cannot cross a newer unlock', async ({ page }) => {
  await setup(page, { hold: [2, 3] })
  await unlock(page)
  await privateData(page)
  await page.evaluate(() => {
    window.emitOwnerTestAuthEvent('TOKEN_REFRESHED', 'fixture.owner.next')
    window.setOwnerTestToken('fixture.owner.next')
  })
  await waitAccess(page, 2)
  await page.evaluate(() => {
    window.emitOwnerTestAuthEvent('TOKEN_REFRESHED', 'fixture.owner.third')
    window.setOwnerTestToken('fixture.owner.next')
  })
  await checking(page)
  await page.evaluate(() => window.setOwnerTestVisibility('hidden'))
  await locked(page)
  await page.evaluate(() => window.setOwnerTestVisibility('visible'))
  await page.evaluate(() => window.setOwnerTestToken('fixture.owner.third'))
  await locked(page)
  await settle(page)
  expect(await count(page, 'accesses')).toBe(2)
  expect(await page.evaluate(() => window.ownerMock.accesses[1].signal.aborted)).toBe(true)
  await unlock(page)
  await waitAccess(page, 3)
  await release(page, 2)
  await checking(page)
  await settle(page)
  expect(await count(page, 'reads')).toBe(1)
  await expect(page.getByText('creator', { exact: true })).toHaveCount(0)
  await release(page, 3)
  await privateData(page)
  await waitRead(page, 2)
})

for (const scenario of ['identity-roundtrip', 'token-roundtrip', 'recovery-other', 'recovery-same', 'initial-identity-roundtrip']) {
  test(`${scenario} invalidates synchronously and needs a new check or lock`, async ({ page }) => {
    await setup(page, { hold: [2] })
    await unlock(page)
    await privateData(page)
    await openAction(page)
    await page.evaluate(({ scenario, ownerId, otherId, tokenA, tokenB }) => {
      const set = (id, token) => window.setOwnerTestAccount({ user: { id }, access_token: token }, { account_role: 'owner' })
      if (scenario === 'recovery-other' || scenario === 'recovery-same') {
        const id = scenario === 'recovery-other' ? otherId : ownerId
        const token = scenario === 'recovery-other' ? tokenB : tokenA
        window.emitOwnerTestAuthEvent('PASSWORD_RECOVERY', token, id)
        set(id, token)
      } else {
        const id = scenario === 'token-roundtrip' ? ownerId : otherId
        const event = scenario === 'initial-identity-roundtrip' ? 'INITIAL_SESSION' : 'SIGNED_IN'
        window.emitOwnerTestAuthEvent(event, tokenB, id)
        set(id, tokenB)
        window.emitOwnerTestAuthEvent('SIGNED_IN', tokenA, ownerId)
        set(ownerId, tokenA)
      }
      document.querySelector('.fv-oc-form').requestSubmit()
    }, { scenario, ownerId, otherId, tokenA, tokenB })
    await assertNoDispatch(page)
    if (scenario === 'token-roundtrip') {
      await waitAccess(page, 2)
      await checking(page)
    } else {
      await locked(page)
      await settle(page)
      expect(await count(page, 'accesses')).toBe(1)
      await unlock(page)
      await waitAccess(page, 2)
    }
    expect(await count(page, 'reads')).toBe(1)
    await expect(page.getByText('creator', { exact: true })).toHaveCount(0)
    await release(page, 2)
    await privateData(page)
    await waitRead(page, 2)
    await assertNoDispatch(page)
  })
}

test('same-session INITIAL_SESSION and SIGNED_IN do not disrupt a held check or normal actions', async ({ page }) => {
  await setup(page, { hold: [1], initial: true })
  await unlock(page)
  await waitAccess(page, 1)
  await page.evaluate(() => {
    window.emitOwnerTestAuthEvent('INITIAL_SESSION', 'fixture.owner.token')
    window.emitOwnerTestAuthEvent('SIGNED_IN', 'fixture.owner.token')
  })
  await release(page, 1)
  await privateData(page)
  await openAction(page)
  await page.evaluate(() => {
    window.emitOwnerTestAuthEvent('INITIAL_SESSION', 'fixture.owner.token')
    window.emitOwnerTestAuthEvent('SIGNED_IN', 'fixture.owner.token')
    document.querySelector('.fv-oc-form').requestSubmit()
  })
  await expect.poll(() => count(page, 'commands')).toBe(1)
  expect(await page.evaluate(() => window.ownerMock.confirmations)).toBe(1)
  expect(await count(page, 'accesses')).toBe(1)
})

test('a same-token refresh after an unlock click invalidates that old permit', async ({ page }) => {
  await setup(page, { initial: true })
  await locked(page)
  await page.evaluate(() => {
    document.querySelector('.fv-owner-lock button').click()
    window.emitOwnerTestAuthEvent('TOKEN_REFRESHED', 'fixture.owner.token')
  })
  await locked(page)
  await settle(page)
  expect(await count(page, 'accesses')).toBe(0)
  await unlock(page)
  await privateData(page)
  expect(await count(page, 'accesses')).toBe(1)
})

test('a same-token refresh invalidates a held initial access check until a new unlock', async ({ page }) => {
  await setup(page, { hold: [1, 2], initial: true })
  await unlock(page)
  await waitAccess(page, 1)
  await page.evaluate(() => window.emitOwnerTestAuthEvent('TOKEN_REFRESHED', 'fixture.owner.token'))
  await locked(page)
  expect(await page.evaluate(() => window.ownerMock.accesses[0].signal.aborted)).toBe(true)
  await release(page, 1)
  await settle(page)
  expect(await count(page, 'accesses')).toBe(1)
  expect(await count(page, 'reads')).toBe(0)
  await unlock(page)
  await waitAccess(page, 2)
  await release(page, 2)
  await privateData(page)
})

test('an initial null session followed by a normal sign-in can explicitly unlock', async ({ page }) => {
  await setup(page, { initial: true, signedout: true })
  await expect(page.getByRole('heading', { name: 'Sign in to Fameverse' })).toBeVisible()
  await page.evaluate(({ ownerId, tokenA }) => {
    window.emitOwnerTestAuthEvent('SIGNED_IN', tokenA, ownerId)
    window.setOwnerTestAccount({ user: { id: ownerId }, access_token: tokenA }, { account_role: 'owner' })
  }, { ownerId, tokenA })
  await locked(page)
  expect(await count(page, 'accesses')).toBe(0)
  await unlock(page)
  await privateData(page)
  expect(await count(page, 'accesses')).toBe(1)
})

for (const event of ['USER_UPDATED', 'MFA_CHALLENGE_VERIFIED']) {
  test(`same-session ${event} blocks the old action and rechecks access`, async ({ page }) => {
    await setup(page, { hold: [2] })
    await unlock(page)
    await privateData(page)
    await openAction(page)
    await page.evaluate(kind => {
      window.emitOwnerTestAuthEvent(kind, 'fixture.owner.token')
      document.querySelector('.fv-oc-form').requestSubmit()
    }, event)
    await assertNoDispatch(page)
    await waitAccess(page, 2)
    await checking(page)
    expect(await count(page, 'reads')).toBe(1)
    await release(page, 2)
    await privateData(page)
    await waitRead(page, 2)
  })
}

test('a changed same-user sign-in retains the original five-minute lease deadline', async ({ page }) => {
  await setup(page, { clock: true })
  await unlock(page, true)
  await privateData(page)
  await page.clock.fastForward(4 * 60 * 1000)
  await page.evaluate(() => {
    window.emitOwnerTestAuthEvent('SIGNED_IN', 'fixture.owner.next')
    window.setOwnerTestToken('fixture.owner.next')
  })
  await page.clock.fastForward(100)
  await privateData(page)
  await waitAccess(page, 2)
  await page.clock.fastForward(60 * 1000)
  await locked(page)
  expect(await count(page, 'reads')).toBe(2)
})

test('the original deadline expires while a refresh session remains mismatched', async ({ page }) => {
  await setup(page, { clock: true })
  await unlock(page, true)
  await privateData(page)
  await page.clock.fastForward(4 * 60 * 1000)
  await page.evaluate(() => {
    window.emitOwnerTestAuthEvent('TOKEN_REFRESHED', 'fixture.owner.next')
    window.setOwnerTestToken('fixture.owner.token')
  })
  await checking(page)
  await page.clock.fastForward(60 * 1000)
  await locked(page)
  await page.evaluate(() => window.setOwnerTestToken('fixture.owner.next'))
  await locked(page)
  await page.clock.fastForward(1000)
  expect(await count(page, 'accesses')).toBe(1)
  expect(await count(page, 'reads')).toBe(1)
  await unlock(page, true)
  await privateData(page)
  expect(await count(page, 'accesses')).toBe(2)
})

test('callbacks from an old StrictMode gate cannot lock a newer identity lease', async ({ page }) => {
  await setup(page, { initial: true })
  await unlock(page)
  await privateData(page)
  await page.evaluate(() => { window.oldVisibilityCallbacks = [...window.visibilityCallbacks] })
  await page.evaluate(({ ownerId, otherId, tokenA, tokenB }) => {
    window.emitOwnerTestAuthEvent('SIGNED_IN', tokenB, otherId)
    window.setOwnerTestAccount({ user: { id: otherId }, access_token: tokenB }, { account_role: 'owner' })
    window.emitOwnerTestAuthEvent('SIGNED_IN', tokenA, ownerId)
    window.setOwnerTestAccount({ user: { id: ownerId }, access_token: tokenA }, { account_role: 'owner' })
  }, { ownerId, otherId, tokenA, tokenB })
  await locked(page)
  await unlock(page)
  await privateData(page)
  expect(await page.evaluate(() => window.visibilityCallbacks.length > window.oldVisibilityCallbacks.length)).toBe(true)
  await page.evaluate(() => {
    window.setOwnerRawVisibility('hidden')
    window.oldVisibilityCallbacks.forEach(callback => callback(new Event('visibilitychange')))
    window.setOwnerRawVisibility('visible')
  })
  await privateData(page)
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toHaveCount(0)
  expect(await count(page, 'accesses')).toBe(2)
})
