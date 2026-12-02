import { expect, test } from '@playwright/test'

test('reserve figures are reported without claiming verified provider funds', async ({ page }) => {
  await page.route('https://**/*', route => route.abort())
  await page.route('**/api/owner/control', route => route.fulfill({
    json: { authorized: true, mode: 'owner-access' },
  }))
  await page.route('**/api/owner/console', route => {
    const { section } = route.request().postDataJSON()
    const data = section === 'overview'
      ? { overview: { reward_reserve_cents: 12500 }, users: 1, live: 0 }
      : { summary: { reserve_gross_cents: 12500, lifetime_allocated_gross_cents: 15000 } }
    return route.fulfill({ json: { authorized: true, ...data } })
  })

  await page.goto('/tests/fixtures/owner.html')
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await expect(page.getByText('Reported reward reserve', { exact: true })).toBeVisible()
  await expect(page.getByText('$125.00', { exact: true })).toBeVisible()
  await expect(page.getByText(/Bank or payment-provider funds have not been verified/)).toBeVisible()

  await page.locator('.fv-oc-sidebar a[href="/owner/funding"]').click()
  await expect(page.getByText('Reported reserve', { exact: true })).toBeVisible()
  await expect(page.getByText('$125.00', { exact: true })).toBeVisible()
  await expect(page.getByText(/Bank or payment-provider funds have not been verified/)).toBeVisible()
  await expect(page.getByText('Available reserve', { exact: true })).toHaveCount(0)
})
