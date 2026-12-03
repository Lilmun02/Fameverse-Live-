import { expect, test } from '@playwright/test'
const user='33333333-3333-4333-8333-333333333333'
const audit='99999999-9999-4999-8999-999999999999'

test.beforeEach(async ({ page }) => {
  await page.route('https://**/*', route=>route.abort())
  await page.route('**/api/owner/control', route=>route.fulfill({json:{authorized:true,mode:'owner-access'}}))
})

test('unsupported controls cannot invoke validation or execution, even if advertised', async ({ page }) => {
  const commands=[]
  await page.route('**/api/owner/console', route=>{
    const body=route.request().postDataJSON()
    if(body.action!=='read') commands.push(body)
    return route.fulfill({json:{authorized:true,items:[{id:user,user_id:user,username:'member'}],
      controls:{mode:'restricted-execution',executable:['warn','kick_live','hold_payout']}}})
  })
  await page.goto('/tests/fixtures/owner.html?section=users')
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await expect(page.locator('.fv-oc-record')).toHaveCount(1)
  await expect(page.getByText('Administrative actions in this section are unavailable', {exact:false})).toBeVisible()
  for(const label of ['Warn member','Review available user management controls','Validate in preview']){
    await expect(page.getByRole('button',{name:label,exact:true})).toHaveCount(0)
  }
  await page.locator('a[href="/owner/live"]').first().click()
  await expect(page.locator('.fv-oc-record')).toHaveCount(1)
  await expect(page.getByRole('button',{name:'Kick from live',exact:true})).toHaveCount(0)
  await page.locator('a[href="/owner/finance"]').first().click()
  await expect(page.locator('.fv-oc-record')).toHaveCount(1)
  await expect(page.getByRole('button',{name:'Hold payout for review',exact:true})).toHaveCount(0)
  expect(commands).toEqual([])
})

test('advertised badge execution requires confirmation and a real audited response', async ({ page }) => {
  const commands=[]
  const confirmations=[]
  page.on('dialog',dialog=>{confirmations.push(dialog.message());return dialog.accept()})
  await page.route('**/api/owner/console', route=>{
    const body=route.request().postDataJSON()
    if(body.action==='execute_action'){
      commands.push(body)
      return route.fulfill({json:{authorized:true,applied:true,recorded:true,auditId:audit,
        operation:body.operation,targetId:body.targetId,message:'Confirmed'}})
    }
    return route.fulfill({json:{authorized:true,items:[{user_id:user,username:'creator'}],
      controls:{mode:'restricted-execution',executable:['approve_badge','reject_badge']}}})
  })
  await page.goto('/tests/fixtures/owner.html?section=badges')
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await page.getByRole('button',{name:'Approve badge',exact:true}).click()
  await expect(page.getByLabel('Target user / room / request ID')).toHaveValue(user)
  await page.locator('#fv-oc-operation').selectOption('reject_badge')
  await expect(page.getByLabel('Target user / room / request ID')).toHaveValue(user)
  await page.getByLabel('Reason and supporting context').fill('Reviewed the supporting creator evidence.')
  await page.getByRole('button',{name:'Apply audited change'}).click()
  await expect(page.getByText('Applied and recorded. Audit ID: '+audit)).toBeVisible()
  expect(commands).toHaveLength(1)
  expect(confirmations).toEqual(['Apply this change to the Fameverse backend and record an audit event?'])
  expect(commands[0]).toMatchObject({action:'execute_action',operation:'reject_badge',targetId:user,confirmed:true})
  expect(commands[0].idempotencyKey).toMatch(/^[0-9a-f-]{36}$/)
})

test('confirmed audit result remains visible when the subsequent section refresh fails', async ({ page }) => {
  let reads=0
  page.on('dialog',dialog=>dialog.accept())
  await page.route('**/api/owner/console',route=>{
    const body=route.request().postDataJSON()
    if(body.action==='execute_action') return route.fulfill({json:{authorized:true,applied:true,recorded:true,
      auditId:audit,operation:body.operation,targetId:body.targetId}})
    reads++
    if(reads>1) return route.fulfill({status:503,json:{error:'Read unavailable'}})
    return route.fulfill({json:{authorized:true,items:[{user_id:user,username:'creator'}],
      controls:{mode:'restricted-execution',executable:['approve_badge']}}})
  })
  await page.goto('/tests/fixtures/owner.html?section=badges')
  await page.getByRole('button',{name:'Unlock secure access'}).click()
  await page.getByRole('button',{name:'Approve badge',exact:true}).click()
  await page.getByLabel('Reason and supporting context').fill('Reviewed the supporting creator evidence.')
  await page.getByRole('button',{name:'Apply audited change'}).click()
  await expect.poll(()=>reads).toBe(2)
  await expect(page.getByText('Applied and recorded. Audit ID: '+audit)).toBeVisible()
  await expect(page.getByRole('button',{name:'Apply audited change'})).toHaveCount(0)
})

test('an uncertain pending action remains visible when a concurrent refresh fails',async({page})=>{
  let finish,reads=0,commands=0
  const pending=new Promise(resolve=>{finish=resolve})
  page.on('dialog',dialog=>dialog.accept())
  await page.route('**/api/owner/console',async route=>{
    const body=route.request().postDataJSON()
    if(body.action==='execute_action'){
      commands++
      await pending
      return route.fulfill({status:503,json:{error:'Unconfirmed'}})
    }
    reads++
    if(reads>1) return route.fulfill({status:503,json:{error:'Read unavailable'}})
    return route.fulfill({json:{authorized:true,items:[{user_id:user,username:'creator'}],
      controls:{mode:'restricted-execution',executable:['approve_badge']}}})
  })
  await page.goto('/tests/fixtures/owner.html?section=badges')
  await page.getByRole('button',{name:'Unlock secure access'}).click()
  await page.getByRole('button',{name:'Approve badge',exact:true}).click()
  await page.getByLabel('Reason and supporting context').fill('Reviewed the supporting creator evidence.')
  await page.getByRole('button',{name:'Apply audited change'}).click()
  await expect.poll(()=>commands).toBe(1)
  await page.locator('.fv-oc-top-actions').getByRole('button',{name:'Refresh'}).evaluate(button=>button.click())
  await expect.poll(()=>reads).toBe(2)
  await expect(page.getByText('Read unavailable',{exact:false})).toBeVisible()
  await expect(page.getByText('Action pending. Wait for the server response.')).toBeVisible()
  finish()
  await expect(page.getByText('The outcome could not be confirmed.',{exact:false})).toBeVisible()
  await expect(page.getByRole('button',{name:'Apply audited change'})).toHaveCount(0)
})

test('a removed selected operation cannot look actionable when another remains available',async({page})=>{
  let reads=0
  await page.route('**/api/owner/console',route=>{
    reads++
    return route.fulfill({json:{authorized:true,items:[{user_id:user,username:'creator'}],
      controls:{mode:'restricted-execution',executable:reads===1 ? ['approve_badge'] : ['reject_badge']}}})
  })
  await page.goto('/tests/fixtures/owner.html?section=badges')
  await page.getByRole('button',{name:'Unlock secure access'}).click()
  await page.getByRole('button',{name:'Approve badge',exact:true}).click()
  await page.getByLabel('Reason and supporting context').fill('Reviewed the supporting creator evidence.')
  await page.locator('.fv-oc-top-actions').getByRole('button',{name:'Refresh'}).evaluate(button=>button.click())
  await expect.poll(()=>reads).toBe(2)
  await expect(page.getByText('This control is no longer available.',{exact:false})).toBeVisible()
  await expect(page.getByRole('button',{name:'Apply audited change'})).toHaveCount(0)
})

for(const result of [
  {authorized:true,applied:false,recorded:true,auditId:audit},
  {authorized:true,applied:true,recorded:false,auditId:audit},
  {authorized:true,applied:true,recorded:true},
  {authorized:true,applied:'true',recorded:true,auditId:audit},
  {authorized:true,applied:true,recorded:'true',auditId:audit},
  {authorized:true,applied:true,recorded:true,auditId:'  '},
  {authorized:true,applied:true,recorded:true,auditId:42},
  {authorized:true,applied:true,recorded:true,auditId:'not-a-uuid'},
  {authorized:true,applied:true,recorded:true,auditId:audit,error:'inconsistent'},
]){
  test(`does not claim success without strict confirmation: ${JSON.stringify(result)}`,async({page})=>{
    page.on('dialog',dialog=>dialog.accept())
    await page.route('**/api/owner/console',route=>{
      const body=route.request().postDataJSON()
      if(body.action==='execute_action') return route.fulfill({json:{operation:body.operation,targetId:body.targetId,...result}})
      return route.fulfill({json:{authorized:true,items:[{user_id:user,username:'creator'}],
        controls:{mode:'restricted-execution',executable:['approve_badge']}}})
    })
    await page.goto('/tests/fixtures/owner.html?section=badges')
    await page.getByRole('button',{name:'Unlock secure access'}).click()
    await page.getByRole('button',{name:'Approve badge',exact:true}).click()
    await page.getByLabel('Reason and supporting context').fill('Reviewed the supporting creator evidence.')
    await page.getByRole('button',{name:'Apply audited change'}).click()
    await expect(page.getByText('The outcome could not be confirmed.',{exact:false})).toBeVisible()
    await expect(page.getByText('Applied and recorded.',{exact:false})).toHaveCount(0)
  })
}

for(const status of [408,409,500]){
  test(`does not assume an HTTP ${status} command outcome is a definite rejection`,async({page})=>{
    page.on('dialog',dialog=>dialog.accept())
    await page.route('**/api/owner/console',route=>{
      const body=route.request().postDataJSON()
      if(body.action==='execute_action') return route.fulfill({status,json:{error:{unexpected:'value'}}})
      return route.fulfill({json:{authorized:true,items:[{user_id:user,username:'creator'}],
        controls:{mode:'restricted-execution',executable:['approve_badge']}}})
    })
    await page.goto('/tests/fixtures/owner.html?section=badges')
    await page.getByRole('button',{name:'Unlock secure access'}).click()
    await page.getByRole('button',{name:'Approve badge',exact:true}).click()
    await page.getByLabel('Reason and supporting context').fill('Reviewed the supporting creator evidence.')
    await page.getByRole('button',{name:'Apply audited change'}).click()
    await expect(page.getByText('The outcome could not be confirmed.',{exact:false})).toBeVisible()
    await expect(page.getByText('Applied and recorded.',{exact:false})).toHaveCount(0)
  })
}
