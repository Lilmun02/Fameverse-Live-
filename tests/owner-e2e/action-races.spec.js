import { expect, test } from '@playwright/test'

test('duplicate submits coalesce and a late result cannot cross section navigation', async ({ page }) => {
  let finish
  const pending=new Promise(resolve=>{finish=resolve})
  let commands=0
  page.on('dialog',dialog=>dialog.accept())
  await page.route('https://**/*',route=>route.abort())
  await page.route('**/api/owner/control',route=>route.fulfill({json:{authorized:true,mode:'owner-access'}}))
  await page.route('**/api/owner/console',async route=>{
    const body=route.request().postDataJSON()
    if(body.action==='execute_action'){
      commands++
      await pending
      return route.fulfill({json:{authorized:true,applied:true,recorded:true,
        auditId:'99999999-9999-4999-8999-999999999999',operation:body.operation,
        targetId:body.targetId,message:'Late action response'}}).catch(()=>{})
    }
    return route.fulfill({json:{authorized:true,items:body.section==='badges' ?
      [{user_id:'22222222-2222-4222-8222-222222222222',username:'creator'}] : [],users:1,live:0,
      controls:{mode:'restricted-execution',executable:['approve_badge','reject_badge']}}})
  })
  await page.goto('/tests/fixtures/owner.html')
  await page.getByRole('button', { name: 'Unlock secure access' }).click()
  await page.locator('a[href="/owner/badges"]').first().click()
  await page.getByRole('button',{name:'Approve badge',exact:true}).click()
  await page.getByLabel('Reason and supporting context').fill('Review the submitted creator evidence.')
  await page.locator('.fv-oc-form').evaluate(form=>{form.requestSubmit();form.requestSubmit()})
  await expect.poll(()=>commands).toBe(1)
  await expect(page.locator('#fv-oc-operation')).toBeDisabled()
  await page.goBack()
  await expect(page.getByRole('heading',{name:'Overview',exact:true})).toBeVisible()
  finish()
  await page.locator('a[href="/owner/audit"]').click()
  await expect(page.getByRole('heading',{name:'Audit Logs',exact:true})).toBeVisible()
  await expect(page.getByText('Late action response',{exact:true})).toHaveCount(0)
  expect(commands).toBe(1)
})
