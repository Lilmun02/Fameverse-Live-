import {test,expect} from '@playwright/test'
test.use({serviceWorkers:'block'})

const self='00000000-0000-4000-8000-000000000001'
const user={id:self,aud:'authenticated',role:'authenticated',email:'reader@example.test',app_metadata:{},user_metadata:{}}
const jwt=[{alg:'HS256',typ:'JWT'},{sub:self,role:'authenticated',exp:Math.floor(Date.now()/1000)+3600},'local-test'].map(x=>Buffer.from(JSON.stringify(x)).toString('base64url')).join('.')

// Test-only network: no real email is sent and no real password changes.
async function fixture(page){
  const calls={recover:[],update:[]}
  await page.route('https://*.supabase.co/**',async route=>{
    const req=route.request(),url=new URL(req.url()),name=url.pathname.split('/').pop()
    if(name==='recover'){calls.recover.push({body:req.postDataJSON(),redirect:url.searchParams.get('redirect_to')});return route.fulfill({json:{}})}
    if(name==='user'&&req.method()==='PUT'){calls.update.push(req.postDataJSON());return route.fulfill({json:user})}
    if(name==='token')return route.fulfill({json:{access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'local-fixture',user}})
    if(name==='user')return route.fulfill({json:user})
    if(name==='profiles')return route.fulfill({json:url.searchParams.has('id')?{id:self,display_name:'Reader'}:[]})
    await route.fulfill({json:[]})
  })
  return calls
}

test('forgot password requests a reset email back to this PWA',async({page})=>{
  const calls=await fixture(page)
  await page.goto('/')
  await page.getByRole('button',{name:'Forgot password?'}).click()
  await expect(page.getByText('Enter your email address first.')).toBeVisible()
  await page.getByLabel('Email',{exact:true}).fill('reader@example.test')
  await page.getByRole('button',{name:'Forgot password?'}).click()
  await expect(page.getByText(/check your email/)).toBeVisible()
  expect(calls.recover).toHaveLength(1)
  expect(calls.recover[0].body.email).toBe('reader@example.test')
  expect(calls.recover[0].redirect).toBe('http://127.0.0.1:4173/')
  await page.getByRole('button',{name:'Forgot password?'}).click()
  await expect(page.getByText(/Please wait \d+ seconds/)).toBeVisible()
  expect(calls.recover).toHaveLength(1)
})

test('a recovery link sets a new password only after confirmation',async({page})=>{
  const calls=await fixture(page)
  await page.goto(`/#access_token=${jwt}&refresh_token=local-fixture&expires_in=3600&token_type=bearer&type=recovery`)
  const card=page.getByRole('region',{name:'Set a new password'})
  await expect(card.getByRole('button',{name:'Update password'})).toBeEnabled()
  await card.getByLabel('New password',{exact:true}).fill('new-secret-1')
  await card.getByLabel('Confirm new password').fill('different-1')
  await card.getByRole('button',{name:'Update password'}).click()
  await expect(card.getByText('Passwords do not match.')).toBeVisible()
  expect(calls.update).toHaveLength(0)
  await card.getByLabel('Confirm new password').fill('new-secret-1')
  await card.getByRole('button',{name:'Update password'}).click()
  await expect(page.getByText('Password updated.')).toBeVisible()
  expect(calls.update).toHaveLength(1)
  expect(calls.update[0].password).toBe('new-secret-1')
  expect(page.url()).not.toContain('access_token')
})

test('a recovery marker without a recovery session cannot change a password',async({page})=>{
  const calls=await fixture(page)
  await page.route('https://*.supabase.co/auth/v1/user',route=>route.fulfill({status:401,json:{message:'invalid'}}))
  await page.goto('/#access_token=bad&refresh_token=x&expires_in=3600&token_type=bearer&type=recovery')
  const card=page.getByRole('region',{name:'Set a new password'})
  await expect(card.getByRole('button',{name:'Update password'})).toBeDisabled()
  expect(calls.update).toHaveLength(0)
})

test('signed-in Settings sends a password reset to the account email',async({page})=>{
  const calls=await fixture(page)
  await page.goto('/')
  await page.getByLabel('Email',{exact:true}).fill('reader@example.test')
  await page.getByLabel('Password',{exact:true}).fill('local-test-only')
  await page.getByRole('button',{name:'Sign in',exact:true}).click()
  await page.getByRole('navigation',{name:'Primary'}).getByRole('button',{name:'Profile',exact:true}).click()
  await page.getByRole('button',{name:'Settings',exact:true}).click()
  await page.getByRole('button',{name:/Account & security/}).click()
  await expect(page.getByText('Security controls expand before public testing')).toHaveCount(0)
  await page.getByRole('button',{name:'Send password reset email'}).click()
  await expect(page.getByText(/check your email/)).toBeVisible()
  expect(calls.recover.map(c=>c.body.email)).toEqual(['reader@example.test'])
})
