import { expect, test } from '@playwright/test'

test('public browser boots into Fameverse home without page errors', async ({ page }) => {
  const pageErrors = []
  page.on('pageerror', (error) => pageErrors.push(error.message))

  await page.goto('/', { waitUntil: 'domcontentloaded' })

  await expect(page).toHaveTitle(/Fameverse Live/)
  await expect(page.locator('#root .boot-splash')).toHaveCount(0, { timeout: 15000 })
  await expect(page.getByRole('heading', { name: /Make every moment/ })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Discover members' })).toHaveAttribute('href', '/discover')
  expect(pageErrors).toEqual([])
})

test('coin store deep link renders directly', async ({ page }) => {
  await page.goto('/coins', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: 'Fame Coins' })).toBeVisible({ timeout: 15000 })
  await expect(page.getByText('Sign in before checkout')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Sign in to buy' })).toHaveCount(3)
})

test('password recovery without a recovery session offers the email request form', async ({ page }) => {
  await page.goto('/reset-password', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: 'Reset your password' })).toBeVisible({ timeout: 15000 })
  await expect(page.getByLabel('Email address')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Email me a reset link' })).toBeVisible()
  await expect(page.getByLabel('New password')).toHaveCount(0)
})

test.describe('isolated recovery-session UI', () => {
  test.use({ serviceWorkers: 'block' })

  test('a simulated recovery session shows the new-password form', async ({ page }) => {
    const userId = '11111111-1111-4111-8111-111111111111'
    const payload = Buffer.from(JSON.stringify({ sub: userId, exp: 2147483647, aud: 'authenticated' })).toString('base64url')
    const token = `e30.${payload}.fixture`
    await page.route('https://**/*', route => route.abort())
    await page.route('**/auth/v1/user', route => route.fulfill({
      json: { id: userId, email: 'fixture@example.test', aud: 'authenticated', role: 'authenticated' },
    }))
    await page.goto(`/reset-password#access_token=${token}&refresh_token=fixture-refresh&expires_in=3600&token_type=bearer&type=recovery`, { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('heading', { name: 'Set a new password' })).toBeVisible({ timeout: 15000 })
    await expect(page.getByLabel('New password')).toBeVisible()
  })
})
