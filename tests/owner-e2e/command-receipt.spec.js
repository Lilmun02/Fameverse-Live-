import { expect, test } from '@playwright/test'

const target='abcdefab-1234-4567-89ab-abcdefabcdef'
const other='abcdefab-1234-4567-89ab-abcdefabcdee'
const audit='99999999-9999-4999-8999-999999999999'
const base={authorized:true,applied:true,recorded:true,auditId:audit,operation:'approve_badge',targetId:target}
const unknown='The outcome could not be confirmed. Contact the COO before retrying; the server may have applied the action.'

async function setup(page, responder) {
  const commands=[], reads=[]
  page.on('dialog',dialog=>dialog.accept())
  // All APIs are simulated; only loopback Vite assets can reach the network.
  await page.route('**/*',route=>{
    const url=new URL(route.request().url())
    return url.origin==='http://127.0.0.1:5175' && !url.pathname.startsWith('/api/') ? route.continue() : route.abort()
  })
  await page.route('**/api/owner/control',route=>route.fulfill({json:{authorized:true,mode:'owner-access'}}))
  await page.route('**/api/owner/console',route=>{
    const body=route.request().postDataJSON()
    if(body.action==='execute_action') { commands.push(body); return responder(route,body,commands.length) }
    reads.push(body)
    return route.fulfill({json:{authorized:true,items:[{user_id:target,username:'creator'}],
      controls:{mode:'restricted-execution',executable:['approve_badge','reject_badge']}}})
  })
  await page.goto('/tests/fixtures/owner.html?section=badges')
  await page.getByRole('button',{name:'Unlock secure access'}).click()
  await page.getByRole('button',{name:'Approve badge',exact:true}).click()
  await page.getByLabel('Reason and supporting context').fill('Reviewed the supporting creator evidence.')
  return {commands,reads}
}
const submit=page=>page.getByRole('button',{name:'Apply audited change'}).click()
const assertUnknown=async page=>{
  await expect(page.getByText(unknown,{exact:true})).toBeVisible()
  await expect(page.getByText('Applied and recorded.',{exact:false})).toHaveCount(0)
}

test('a matching receipt, including a case-equivalent UUID and replay, can confirm success',async({page})=>{
  const traffic=await setup(page,route=>route.fulfill({json:{...base,targetId:target.toUpperCase(),replayed:true}}))
  await submit(page)
  await expect(page.getByText('Applied and recorded. Audit ID: '+audit)).toBeVisible()
  expect(traffic.commands).toHaveLength(1)
  expect(traffic.commands[0]).toMatchObject({operation:'approve_badge',targetId:target,confirmed:true})
})

test('case-equivalent target confirms when the submitted UUID is uppercase',async({page})=>{
  const traffic=await setup(page,route=>route.fulfill({json:base}))
  await page.getByLabel('Target user / room / request ID').fill(target.toUpperCase())
  await submit(page)
  await expect(page.getByText('Applied and recorded. Audit ID: '+audit)).toBeVisible()
  expect(traffic.commands[0].targetId).toBe(target.toUpperCase())
})

test('a matching malformed submitted target remains unconfirmed',async({page})=>{
  const traffic=await setup(page,route=>route.fulfill({json:{...base,targetId:'not-a-uuid'}}))
  await page.getByLabel('Target user / room / request ID').fill('not-a-uuid')
  await submit(page)
  await assertUnknown(page)
  expect(traffic.commands).toHaveLength(1)
})

for(const [label,change] of [
  ['wrong operation',{operation:'reject_badge'}], ['uppercase operation',{operation:'APPROVE_BADGE'}],
  ['missing operation',{operation:undefined}], ['null operation',{operation:null}],
  ['nonstring operation',{operation:42}], ['padded operation',{operation:' approve_badge '}],
  ['wrong target',{targetId:other}], ['missing target',{targetId:undefined}],
  ['null target',{targetId:null}], ['nonstring target',{targetId:42}],
  ['invalid target',{targetId:'not-a-uuid'}], ['padded target',{targetId:' '+target}],
]) {
  test(`a ${label} echo is uncertain, not success or an automatic retry`,async({page})=>{
    const traffic=await setup(page,route=>route.fulfill({json:{...base,...change}}))
    await submit(page)
    await assertUnknown(page)
    await page.waitForTimeout(200)
    expect(traffic.commands).toHaveLength(1)
    expect(traffic.reads).toHaveLength(1)
  })
}

test('a held mismatched receipt coalesces double submit and retains the key for an explicit same-key replay',async({page})=>{
  let finish
  const held=new Promise(resolve=>{finish=resolve})
  const traffic=await setup(page,async(route,_body,count)=>{
    if(count===1) { await held; return route.fulfill({json:{...base,operation:'reject_badge'}}) }
    return route.fulfill({json:{...base,replayed:true}})
  })
  await page.locator('.fv-oc-form').evaluate(form=>{form.requestSubmit();form.requestSubmit()})
  await expect.poll(()=>traffic.commands.length).toBe(1)
  await expect(page.getByLabel('Target user / room / request ID')).toBeDisabled()
  finish()
  await assertUnknown(page)
  await page.waitForTimeout(200)
  expect(traffic.commands).toHaveLength(1)
  // This is an explicit simulated user action, not a recommendation to retry.
  await submit(page)
  await expect(page.getByText('Applied and recorded. Audit ID: '+audit)).toBeVisible()
  expect(traffic.commands).toHaveLength(2)
  expect(traffic.commands[1].idempotencyKey).toBe(traffic.commands[0].idempotencyKey)
  expect(traffic.commands[1]).toMatchObject({operation:'approve_badge',targetId:target})
})

test('a lost result remains unknown and produces no automatic retry',async({page})=>{
  const traffic=await setup(page,route=>route.abort('failed'))
  await submit(page)
  await assertUnknown(page)
  await page.waitForTimeout(200)
  expect(traffic.commands).toHaveLength(1)
  expect(traffic.reads).toHaveLength(1)
})
