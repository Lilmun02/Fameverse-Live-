import { expect, test } from '@playwright/test'

test('public browser opens the Fameverse home page without page errors', async ({ page }) => {
  const pageErrors = []
  page.on('pageerror', (error) => pageErrors.push(error.message))

  await page.goto('/', { waitUntil: 'domcontentloaded' })

  await expect(page).toHaveTitle(/Fameverse Live/)
  await expect(page.locator('#root .boot-splash')).toHaveCount(0, { timeout: 15000 })
  await expect(page.getByRole('heading', { name: /Make every moment/ })).toBeVisible()
  await expect(page.getByRole('link',{name:'Discover members'})).toHaveAttribute('href','/discover')
  expect(pageErrors).toEqual([])
})

test('coin store deep link renders directly', async ({ page }) => {
  await page.goto('/coins', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: 'Fame Coins' })).toBeVisible({ timeout: 15000 })
  await expect(page.getByText('Sign in before checkout')).toBeVisible()
})

test('password recovery deep link renders its reset form', async ({ page }) => {
  await page.goto('/reset-password', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading',{name:'Reset your password'})).toBeVisible()
  await expect(page.getByLabel('Email address')).toBeVisible()
  await expect(page.getByLabel('New password')).toHaveCount(0)
})

test('verified recovery session opens the new password form',async({page})=>{
  const user={id:'00000000-0000-4000-8000-000000000001',role:'authenticated',email:'reader@example.test'}
  const exp=Math.floor(Date.now()/1000)+3600
  const token=[{alg:'HS256',typ:'JWT'},{sub:user.id,role:user.role,exp},'fixture'].map(x=>Buffer.from(JSON.stringify(x)).toString('base64url')).join('.')
  await page.route('https://*.supabase.co/**',route=>route.fulfill({
    json:new URL(route.request().url()).pathname==='/auth/v1/user'?user:[]
  }))
  await page.goto('/reset-password#access_token='+token+'&refresh_token=fixture&expires_in=3600&token_type=bearer&type=recovery')
  await expect(page.getByRole('heading', { name: 'Set a new password' })).toBeVisible({ timeout: 15000 })
  await expect(page.getByLabel('New password')).toBeVisible()
})
