import {test,expect} from '@playwright/test'
test.use({serviceWorkers:'block'})

async function openSettings(page,role) {
  const id='00000000-0000-4000-8000-000000000001'
  const user={id,aud:'authenticated',role:'authenticated',email:'fixture@example.test',app_metadata:{},user_metadata:{}}
  const exp=Math.floor(Date.now()/1000)+3600
  const token=[{alg:'HS256',typ:'JWT'},{sub:id,role:'authenticated',exp},'fixture'].map(x=>Buffer.from(JSON.stringify(x)).toString('base64url')).join('.')
  await page.addInitScript(session=>globalThis.localStorage.setItem('sb-lwasmvzsagowgmiqssph-auth-token',JSON.stringify(session)),
    {access_token:token,expires_at:exp,expires_in:3600,refresh_token:'fixture',token_type:'bearer',user})
  const calls=[]
  await page.route('https://*.supabase.co/**',async route=>{
    const req=route.request()
    const name=new URL(req.url()).pathname.split('/').pop()
    let data=[]
    if(name==='user')data=user
    if(name==='profiles')data={id,username:'creator',display_name:'Fameverse'}
    if(name==='account_roles')data={role}
    if(name==='get_my_coin_funding_breakdown')data=[{total_balance:1100,cash_backed_coins:100,promo_coins:1000}]
    if(name==='get_creator_payout_summary')data=[{withdrawable_cents:25}]
    if(name==='stripe-us-payout'){
      const input=req.postDataJSON()
      calls.push(input)
      data=input.action==='owner_test_status'?{enabled:true,phase:'ready',amount_cents:100,bank_ready:true,funds_ready:true}:
        input.action==='owner_test_reconcile'?{status:'paid'}:{status:'processing',stage:'automatic_bank_payout_pending'}
    }
    await route.fulfill({json:data})
  })
  await page.goto('/settings')
  await expect(page.getByTestId('wallet-total')).toHaveText('1,100')
  await expect(page.getByTestId('wallet-purchased')).toHaveText('100')
  await expect(page.getByTestId('wallet-earnings')).toHaveText('$0.25')
  return calls
}

test('member wallet and account pages keep the owner control private', async({page})=>{
  const calls=await openSettings(page,'member')
  await expect(page.locator('.fv-web-identity').getByText('@creator')).toBeVisible()
  await expect(page.getByText('Owner payout test')).toHaveCount(0)
  for(const width of [320,390,1280]){
    await page.setViewportSize({width,height:844})
    expect(await page.evaluate(()=>globalThis.document.documentElement.scrollWidth<=globalThis.innerWidth)).toBeTruthy()
  }
  await page.getByRole('button',{name:'Profile',exact:true}).click()
  await expect(page.getByLabel('Display name')).toBeVisible()
  await page.getByRole('button',{name:'Security',exact:true}).click()
  await expect(page.getByLabel('Account email address')).toBeVisible()
  expect(calls).toEqual([])
})
test('owner cancels, confirms once and checks the bank result without another send',async({page})=>{
  const calls=await openSettings(page,'owner')
  const send=page.getByRole('button',{name:'Test $1 payout'})
  await expect(send).toBeVisible()
  page.once('dialog',dialog=>dialog.dismiss())
  await send.click()
  expect(calls.filter(c=>c.action==='owner_test_withdraw')).toHaveLength(0)
  page.once('dialog',dialog=>dialog.accept())
  await send.click()
  await expect(page.getByText(/Transfer recorded/)).toBeVisible()
  await page.getByRole('button',{name:'Check payout status'}).click()
  await expect(page.getByText(/Stripe reports/)).toBeVisible()
  await expect(send).toHaveCount(0)
  expect(calls.filter(c=>c.action==='owner_test_withdraw')).toEqual([{action:'owner_test_withdraw',amount_cents:100,confirm:true}])
})
