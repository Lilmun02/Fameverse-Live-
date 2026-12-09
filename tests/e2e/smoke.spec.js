import { expect, test } from '@playwright/test'

test('public browser boots into the Fameverse home and migration guide without page errors', async ({ page }) => {
  const pageErrors = []
  page.on('pageerror', (error) => pageErrors.push(error.message))

  await page.goto('/', { waitUntil: 'domcontentloaded' })

  await expect(page).toHaveTitle(/Fameverse Live/)
  await expect(page.locator('#root .boot-splash')).toHaveCount(0, { timeout: 15000 })
  await expect(page.getByRole('heading', { name: /Make every moment/ })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Get Fameverse Live' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Open Fameverse Live' })).toHaveAttribute('href', 'https://fameverse-pwa.vercel.app/')
  await page.getByText('Install on iPhone (iOS)', { exact: true }).click()
  await expect(page.getByText('Choose Add to Home Screen.')).toBeVisible()
  await page.getByText('Install on Android', { exact: true }).click()
  await expect(page.getByText('Open Fameverse Live in Chrome.')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Bring Your Badge' })).toBeVisible()
  await page.getByRole('button', { name: 'Request creator verification' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Sign in to message support' })).toBeVisible()
  expect(pageErrors).toEqual([])
})

test('coin store deep link renders directly', async ({ page }) => {
  await page.goto('/coins', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: 'Fame Coins' })).toBeVisible({ timeout: 15000 })
  await expect(page.getByText('Sign in before checkout')).toBeVisible()
})

test('password recovery deep link renders its reset form', async ({ page }) => {
  await page.goto('/reset-password', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: 'Reset your password' })).toBeVisible({ timeout: 15000 })
  await expect(page.getByLabel('Email address')).toBeVisible()
})
