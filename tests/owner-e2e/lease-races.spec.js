/* global document, window, Node, Date, performance, Response */
import { expect, test } from '@playwright/test'

const origin = 'http://127.0.0.1:5175'
const badgeData = { authorized: true, items: [{ user_id: '22222222-2222-4222-8222-222222222222', username: 'creator' }],
  controls: { mode: 'restricted-execution', executable: ['approve_badge'] } }

async function setup(page, section = '', simulatedClock = false) {
  // No production access: block every non-fixture destination and every
  // unmocked API, including requests that are subsequently aborted.
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    return url.origin === origin && !url.pathname.startsWith('/api/') ? route.continue() : route.abort()
  })
  const calls = { access: 0, reads: [], commands: [] }
  await page.route(origin + '/api/owner/control', route => {
    calls.access++
    return route.fulfill({ json: { authorized: true, mode: 'owner-access' } })
  })
  await page.route(origin + '/api/owner/console', route => {
    const body = route.request().postDataJSON()
    const token = route.request().headers().authorization
    if (body.action === 'read') calls.reads.push(token)
    else calls.commands.push(token)
    return route.fulfill({ json: section === 'badges' ? badgeData : { authorized: true, users: 98765, live: 0 } })
  })
  await page.goto('/tests/fixtures/owner.html' + (section ? '?section=' + section : ''))
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  if (simulatedClock) await page.clock.fastForward(100)
  await expect(page.getByText(section === 'badges' ? 'creator' : '98,765', { exact: true })).toBeVisible()
  return calls
}

async function openAction(page) {
  await page.getByRole('button', { name: 'Approve badge', exact: true }).click()
  await page.getByLabel('Reason and supporting context').fill('Reviewed the supporting creator evidence.')
}

// The timer itself uses its normal, real browser delay. We only move Date.now
// forward, then roll it back immediately after the callback's first clock read.
test('real expiry timer latches a forward-clock observation despite immediate rollback', async ({ page }) => {
  await page.addInitScript(() => {
    const now = Date.now.bind(Date), setTimeoutOriginal = window.setTimeout.bind(window)
    window.wallOffset = 0
    window.timerRaceArmed = false
    window.timerRollbacks = 0
    Date.now = () => {
      const value = now() + window.wallOffset
      if (window.insideExpiryTimer) {
        window.insideExpiryTimer = false
        window.wallOffset = 0
        window.timerRollbacks++
      }
      return value
    }
    window.setTimeout = (fn, delay, ...args) => {
      // Do not shorten or otherwise change the native timeout.
      if (window.timerRaceArmed && typeof delay === 'number' && delay > 800 && delay < 2500) {
        return setTimeoutOriginal(() => { window.insideExpiryTimer = true; fn() }, delay, ...args)
      }
      return setTimeoutOriginal(fn, delay, ...args)
    }
  })
  const calls = await setup(page)
  await page.evaluate(() => {
    window.wallOffset = 298000
    window.timerRaceArmed = true
    window.emitOwnerTestAuthEvent('TOKEN_REFRESHED', 'fixture.owner.refreshed')
    window.setOwnerTestToken('fixture.owner.refreshed')
  })
  await expect.poll(() => calls.access).toBe(2)
  await expect(page.getByText('98,765', { exact: true })).toBeVisible()
  await expect.poll(() => page.evaluate(() => window.timerRollbacks), { timeout: 5000 }).toBe(1)
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  await page.evaluate(() => window.setOwnerTestToken('fixture.owner.refreshed'))
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  expect(calls.access).toBe(2)
})

test('parent expiry observed in render stays latched after rollback during commit', async ({ page }) => {
  await page.addInitScript(() => {
    const now = Date.now.bind(Date)
    window.wallOffset = 0
    window.renderRollbacks = 0
    Date.now = () => now() + window.wallOffset
    for (const method of ['appendChild', 'insertBefore']) {
      const original = Node.prototype[method]
      Node.prototype[method] = function (child, ...args) {
        if (window.wallOffset && this.isConnected && child.textContent?.includes('Owner dashboard locked')) {
          window.wallOffset = 0
          window.renderRollbacks++
        }
        return original.call(this, child, ...args)
      }
    }
  })
  const calls = await setup(page)
  await page.evaluate(() => { window.wallOffset = 360000; window.setOwnerTestToken('fixture.owner.token') })
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  expect(await page.evaluate(() => window.renderRollbacks)).toBe(1)
  await page.evaluate(() => window.setOwnerTestToken('fixture.owner.token'))
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  await expect(page.getByText('98,765', { exact: true })).toHaveCount(0)
  expect(calls.access).toBe(1)
  expect(calls.reads).toHaveLength(1)
})

test('workspace-only expiry observed in render stays latched after rollback during commit', async ({ page }) => {
  await page.addInitScript(() => {
    const now = Date.now.bind(Date), original = Node.prototype.removeChild
    window.wallOffset = 0
    window.workspaceRollback = false
    Date.now = () => now() + window.wallOffset
    Node.prototype.removeChild = function (child) {
      if (window.wallOffset && child.classList?.contains('fv-oc-shell')) {
        window.wallOffset = 0
        window.workspaceRollback = true
      }
      return original.call(this, child)
    }
  })
  const calls = await setup(page)
  await page.evaluate(() => {
    window.wallOffset = 360000
    document.querySelector('.fv-oc-top-actions button').click()
  })
  await expect.poll(() => page.evaluate(() => window.workspaceRollback)).toBe(true)
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  await page.evaluate(() => window.setOwnerTestToken('fixture.owner.token'))
  await expect(page.locator('.fv-oc-shell')).toHaveCount(0)
  expect(calls.access).toBe(1)
  expect(calls.reads).toHaveLength(1)
})

test('stale expiry callbacks cannot lock a newer explicit unlock', async ({ page }) => {
  await page.clock.install()
  await page.addInitScript(() => {
    const original = window.setTimeout.bind(window)
    window.ownerTimerCallbacks = []
    window.setTimeout = (fn, delay, ...args) => {
      if (typeof delay === 'number' && delay > 290000 && delay <= 300000) window.ownerTimerCallbacks.push(fn)
      return original(fn, delay, ...args)
    }
  })
  // Real request barriers, with the browser clock advanced only for deadline tests.
  const calls = { access: 0 }
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    return url.origin === origin && !url.pathname.startsWith('/api/') ? route.continue() : route.abort()
  })
  await page.route(origin + '/api/owner/control', route => { calls.access++; return route.fulfill({ json: { authorized: true, mode: 'owner-access' } }) })
  await page.route(origin + '/api/owner/console', route => route.fulfill({ json: { authorized: true, users: 98765, live: 0 } }))
  await page.goto('/tests/fixtures/owner.html')
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await page.clock.fastForward(100)
  await expect(page.getByText('98,765', { exact: true })).toBeVisible()
  await expect.poll(() => page.evaluate(() => window.ownerTimerCallbacks.length)).toBeGreaterThan(0)
  await page.evaluate(() => { window.oldOwnerTimers = [...window.ownerTimerCallbacks] })
  await page.clock.fastForward(299000)
  await page.getByRole('button', { name: 'Lock', exact: true }).click()
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await page.clock.fastForward(100)
  await expect(page.getByText('98,765', { exact: true })).toBeVisible()
  await page.clock.fastForward(2000)
  await page.evaluate(() => window.oldOwnerTimers.forEach(fn => fn()))
  await expect(page.getByText('98,765', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toHaveCount(0)
  expect(calls.access).toBe(2)
})

for (const event of ['SIGNED_OUT', 'TOKEN_REFRESHED']) {
  test(`${event} blocks same-task action before confirmation and permits only revalidated refresh`, async ({ page }) => {
    await page.addInitScript(() => {
      const originalFetch = window.fetch.bind(window)
      window.commandDispatches = 0
      window.confirmations = 0
      window.confirm = () => { window.confirmations++; return true }
      window.fetch = (url, options) => {
        if (url === '/api/owner/console' && JSON.parse(options.body).action === 'execute_action') window.commandDispatches++
        return originalFetch(url, options)
      }
    })
    const calls = await setup(page, 'badges')
    await openAction(page)
    await page.evaluate(kind => {
      window.emitOwnerTestAuthEvent(kind, kind === 'TOKEN_REFRESHED' ? 'fixture.owner.refreshed' : null)
      document.querySelector('.fv-oc-form').requestSubmit()
      if (kind === 'TOKEN_REFRESHED') window.setOwnerTestToken('fixture.owner.refreshed')
    }, event)
    expect(await page.evaluate(() => ({ commands: window.commandDispatches, confirms: window.confirmations })))
      .toEqual({ commands: 0, confirms: 0 })
    if (event === 'SIGNED_OUT') {
      await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
      expect(calls.access).toBe(1)
    } else {
      await expect.poll(() => calls.access).toBe(2)
      await expect(page.getByText('creator', { exact: true })).toBeVisible()
      expect(calls.reads).toEqual(['Bearer fixture.owner.token', 'Bearer fixture.owner.refreshed'])
    }
    expect(calls.commands).toHaveLength(0)
  })

  for (const stage of ['read', 'execute_action', 'confirm']) {
    test(`${event} during ${stage} prevents old-generation dispatch`, async ({ page }) => {
      await page.addInitScript(() => {
        const originalFetch = window.fetch.bind(window), stringify = JSON.stringify
        window.dispatches = []
        window.raceFired = false
        const fire = () => {
          const kind = window.raceEvent
          window.raceStage = null
          window.raceFired = true
          window.emitOwnerTestAuthEvent(kind, kind === 'TOKEN_REFRESHED' ? 'fixture.owner.refreshed' : null)
          if (kind === 'TOKEN_REFRESHED') window.setOwnerTestToken('fixture.owner.refreshed')
        }
        window.confirm = () => { if (window.raceStage === 'confirm') fire(); return true }
        JSON.stringify = function (value, ...args) {
          const result = stringify.call(this, value, ...args)
          if (window.raceStage && value?.action === window.raceStage) fire()
          return result
        }
        window.fetch = (url, options) => {
          if (url === '/api/owner/console') window.dispatches.push({ action: JSON.parse(options.body).action, token: options.headers.Authorization })
          return originalFetch(url, options)
        }
      })
      const calls = await setup(page, 'badges')
      if (stage !== 'read') await openAction(page)
      await page.evaluate(([kind, phase]) => { window.raceEvent = kind; window.raceStage = phase }, [event, stage])
      if (stage === 'read') await page.getByRole('button', { name: 'Refresh', exact: true }).click()
      else await page.getByRole('button', { name: 'Apply audited change' }).click()
      await expect.poll(() => page.evaluate(() => window.raceFired)).toBe(true)
      if (event === 'SIGNED_OUT') {
        await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
        expect(calls.access).toBe(1)
        expect(calls.reads).toHaveLength(1)
      } else {
        await expect.poll(() => calls.access).toBe(2)
        await expect(page.getByText('creator', { exact: true })).toBeVisible()
        expect(calls.reads).toEqual(['Bearer fixture.owner.token', 'Bearer fixture.owner.refreshed'])
      }
      const dispatches = await page.evaluate(() => window.dispatches)
      expect(dispatches.filter(item => item.action === 'execute_action')).toHaveLength(0)
      expect(dispatches.filter(item => item.action === 'read' && item.token === 'Bearer fixture.owner.token')).toHaveLength(1)
      expect(calls.commands).toHaveLength(0)
    })
  }
}

test('a stale locked-screen click after refresh cannot authorize an old token', async ({ page }) => {
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    return url.origin === origin && !url.pathname.startsWith('/api/') ? route.continue() : route.abort()
  })
  let accesses = 0
  await page.route(origin + '/api/owner/control', route => {
    accesses++
    return route.fulfill({ json: { authorized: true, mode: 'owner-access' } })
  })
  await page.route(origin + '/api/owner/console', route => route.fulfill({ json: { authorized: true, users: 98765, live: 0 } }))
  await page.goto('/tests/fixtures/owner.html')
  await expect(page.getByRole('button', { name: 'Unlock secure access' })).toBeVisible()
  await page.evaluate(() => {
    window.emitOwnerTestAuthEvent('TOKEN_REFRESHED', 'fixture.owner.refreshed')
    document.querySelector('.fv-owner-lock button').click()
  })
  // The guarded click must not even schedule the old-token access request.
  await page.waitForTimeout(350)
  expect(accesses).toBe(0)
  // Even an intervening render carrying the old account is not the refreshed
  // session and must not turn the old credential into a new authorization.
  await page.evaluate(() => window.setOwnerTestToken('fixture.owner.token'))
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await page.waitForTimeout(350)
  expect(accesses).toBe(0)
  await page.evaluate(() => window.setOwnerTestToken('fixture.owner.refreshed'))
  await expect(page.getByRole('button', { name: 'Unlock secure access' })).toBeVisible()
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await expect(page.getByText('98,765', { exact: true })).toBeVisible()
  expect(accesses).toBe(1)
})

test('same-task refresh blocks stale action, keeps the deadline, and permits a fresh unlock', async ({ page }) => {
  await page.clock.install()
  await page.addInitScript(() => {
    const originalFetch = window.fetch.bind(window), originalTimeout = window.setTimeout.bind(window)
    window.commandDispatches = 0
    window.originalLeaseTimers = []
    window.fetch = (url, options) => {
      if (url === '/api/owner/console' && JSON.parse(options.body).action === 'execute_action') window.commandDispatches++
      return originalFetch(url, options)
    }
    window.setTimeout = (fn, delay, ...args) => {
      if (typeof delay === 'number' && delay > 290000 && delay <= 300000) window.originalLeaseTimers.push(fn)
      return originalTimeout(fn, delay, ...args)
    }
    window.confirm = () => true
  })
  const calls = await setup(page, 'badges', true)
  await page.evaluate(() => { window.oldTimers = [...window.originalLeaseTimers] })
  await page.clock.fastForward(4 * 60 * 1000)
  await openAction(page)
  await page.evaluate(() => {
    window.emitOwnerTestAuthEvent('TOKEN_REFRESHED', 'fixture.owner.refreshed')
    document.querySelector('.fv-oc-form').requestSubmit()
    window.setOwnerTestToken('fixture.owner.refreshed')
  })
  expect(await page.evaluate(() => window.commandDispatches)).toBe(0)
  await page.clock.fastForward(100)
  await expect(page.getByText('creator', { exact: true })).toBeVisible()
  expect(calls.access).toBe(2)
  await page.clock.fastForward(60000)
  await expect(page.getByRole('heading', { name: 'Owner dashboard locked' })).toBeVisible()
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await page.clock.fastForward(100)
  await expect(page.getByText('creator', { exact: true })).toBeVisible()
  await page.evaluate(() => window.oldTimers.forEach(fn => fn()))
  await expect(page.getByText('creator', { exact: true })).toBeVisible()
  expect(calls.access).toBe(3)
  expect(calls.commands).toHaveLength(0)
})

test('refresh with no session cannot reauthorize a rerendered old account', async ({ page }) => {
  const calls = await setup(page)
  await page.getByRole('button', { name: 'Lock', exact: true }).click()
  await page.evaluate(() => {
    window.emitOwnerTestAuthEvent('TOKEN_REFRESHED')
    window.setOwnerTestToken('fixture.owner.token')
  })
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await page.waitForTimeout(350)
  expect(calls.access).toBe(1)
  await page.evaluate(() => {
    window.emitOwnerTestAuthEvent('SIGNED_IN', 'fixture.owner.token')
    window.setOwnerTestToken('fixture.owner.token')
  })
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await expect(page.getByText('98,765', { exact: true })).toBeVisible()
  expect(calls.access).toBe(2)
})

test('refresh requires the event user as well as its token before unlocking', async ({ page }) => {
  const calls = await setup(page)
  await page.getByRole('button', { name: 'Lock', exact: true }).click()
  await page.evaluate(() => {
    window.emitOwnerTestAuthEvent('TOKEN_REFRESHED', 'fixture.owner.refreshed', '33333333-3333-4333-8333-333333333333')
    window.setOwnerTestToken('fixture.owner.refreshed')
  })
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await page.waitForTimeout(350)
  expect(calls.access).toBe(1)
  await page.evaluate(() => window.setOwnerTestAccount({
    user: { id: '33333333-3333-4333-8333-333333333333' }, access_token: 'fixture.owner.refreshed',
  }, { account_role: 'owner' }))
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await expect(page.getByText('98,765', { exact: true })).toBeVisible()
  expect(calls.access).toBe(2)
})
