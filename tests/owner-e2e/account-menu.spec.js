/* global document, window */
import { expect, test } from '@playwright/test'

const owner='11111111-1111-4111-8111-111111111111'
const other='22222222-2222-4222-8222-222222222222'
const ownerLink=page=>page.getByRole('link',{name:'Admin Panel'})
const openMenu=page=>page.getByLabel(/^Open your Fameverse account:/).click()
const session=(id,token)=>({user:{id,email:'fixture@example.test'},access_token:token})
const profile=(id,role)=>({id,account_role:role,display_name:'Fixture account'})
const approved={authorized:true,mode:'owner-access'}
const settle=page=>page.evaluate(()=>window.awaitMenuFetchProcessing())

test.beforeEach(async({page})=>{
  await page.route('https://**/*',route=>route.abort())
})

test('opens the existing owner link only after a current server authorization',async({page})=>{
  const requests=[]
  await page.route('**/api/owner/control',route=>{
    requests.push(route.request().postDataJSON())
    return route.fulfill({json:approved})
  })
  await page.goto('/tests/fixtures/owner-menu.html')
  await expect(ownerLink(page)).toHaveCount(0)
  await openMenu(page)
  await expect(ownerLink(page)).toHaveAttribute('href','/?continue=admin')
  expect(requests).toEqual([{action:'access'}])
})

test('guest, member and mismatched stale profile never show or preflight an owner link',async({page})=>{
  let requests=0
  await page.route('**/api/owner/control',route=>{requests++;return route.fulfill({json:approved})})
  await page.goto('/tests/fixtures/owner-menu.html')
  await page.evaluate(({other,owner})=>window.setMenuTestAccount(
    {user:{id:other,email:'member@example.test'},access_token:'member.token'},
    {id:owner,account_role:'owner'}),{other,owner})
  await expect.poll(()=>page.evaluate(()=>window.menuTestCommitted?.userId)).toBe(other)
  await openMenu(page)
  await expect.poll(()=>page.evaluate(()=>window.menuTestToggles)).toBeGreaterThan(0)
  await settle(page)
  await expect(ownerLink(page)).toHaveCount(0)
  expect(requests).toBe(0)
  await page.evaluate(({other})=>window.setMenuTestAccount(
    {user:{id:other,email:'member@example.test'},access_token:'member.token'},
    {id:other,account_role:'member'}),{other})
  await expect.poll(()=>page.evaluate(()=>window.menuTestCommitted?.role)).toBe('member')
  await settle(page)
  await expect(ownerLink(page)).toHaveCount(0)
  expect(requests).toBe(0)
  await page.evaluate(()=>window.setMenuTestAccount(null,null))
  await expect(page.getByText('Browsing as a guest')).toBeVisible()
  await expect(ownerLink(page)).toHaveCount(0)
})

for(const [name,response] of [
  ['denial',{status:403,json:{error:'denied'}}],
  ['malformed JSON',{status:200,contentType:'application/json',body:'{bad json'}],
  ['incorrect mode',{status:200,json:{authorized:true,mode:'read-only'}}],
  ['contradictory error',{status:200,json:{...approved,error:'denied'}}],
  ['string approval',{status:200,json:{authorized:'true',mode:'owner-access'}}],
  ['wrong content type',{status:200,contentType:'text/html',body:JSON.stringify(approved)}],
]){
  test(`${name} never reveals the owner link after the response`,async({page})=>{
    let completed=0
    await page.route('**/api/owner/control',async route=>{await route.fulfill(response);completed++})
    await page.goto('/tests/fixtures/owner-menu.html')
    await openMenu(page)
    await expect.poll(()=>completed).toBe(1)
    await settle(page)
    if(name==='malformed JSON') expect(await page.evaluate(()=>window.menuJsonReadCount())).toBe(1)
    await expect(ownerLink(page)).toHaveCount(0)
  })
}

test('network failure never reveals the owner link',async({page})=>{
  let completed=0
  await page.route('**/api/owner/control',async route=>{await route.abort('failed');completed++})
  await page.goto('/tests/fixtures/owner-menu.html')
  await openMenu(page)
  await expect.poll(()=>completed).toBe(1)
  await settle(page)
  await expect(ownerLink(page)).toHaveCount(0)
})

test('closing and reopening the menu requires a fresh check and hides a revoked owner',async({page})=>{
  let requests=0,denials=0
  await page.route('**/api/owner/control',async route=>{
    requests++
    if(requests===1) return route.fulfill({json:approved})
    await route.fulfill({status:403,json:{error:'denied'}})
    denials++
  })
  await page.goto('/tests/fixtures/owner-menu.html')
  await openMenu(page)
  await expect(ownerLink(page)).toBeVisible()
  await openMenu(page)
  await expect(ownerLink(page)).toHaveCount(0)
  await openMenu(page)
  await expect.poll(()=>denials).toBe(1)
  await settle(page)
  await expect(ownerLink(page)).toHaveCount(0)
  expect(requests).toBe(2)
})

test('a late previous-token approval cannot override a completed refreshed-session denial',async({page})=>{
  let denials=0,denialToken
  await page.route('**/api/owner/control',async route=>{
    denialToken=route.request().headers().authorization
    await route.fulfill({status:403,json:{error:'denied'}})
    denials++
  })
  await page.goto('/tests/fixtures/owner-menu.html')
  await page.evaluate(()=>window.deferNextMenuAccess())
  await openMenu(page)
  await expect.poll(()=>page.evaluate(()=>window.menuDeferredStarted)).toBe(true)
  await page.evaluate(({session,profile})=>{
    window.emitMenuTestAuthEvent('TOKEN_REFRESHED')
    window.setMenuTestAccount(session,profile)
  },{session:session(owner,'fixture.new.token'),profile:profile(owner,'owner')})
  await expect.poll(()=>denials).toBe(1)
  await page.evaluate(()=>window.awaitMenuFetchAt(1))
  expect(denialToken).toBe('Bearer fixture.new.token')
  await page.evaluate(()=>window.resolveDeferredMenuAccess())
  await settle(page)
  await expect(ownerLink(page)).toHaveCount(0)
})

test('coalesced native close and reopen invalidates an in-flight approval',async({page})=>{
  let denials=0
  await page.route('**/api/owner/control',async route=>{
    await route.fulfill({status:403,json:{error:'denied'}});denials++
  })
  await page.goto('/tests/fixtures/owner-menu.html')
  await page.evaluate(()=>window.deferNextMenuAccess())
  await openMenu(page)
  await expect.poll(()=>page.evaluate(()=>window.menuDeferredStarted)).toBe(true)
  await page.evaluate(()=>{const menu=document.querySelector('details.fv-platform-account');menu.open=false;menu.open=true})
  await expect.poll(()=>denials).toBe(1)
  await page.evaluate(()=>window.awaitMenuFetchAt(1))
  await page.evaluate(()=>window.resolveDeferredMenuAccess())
  await settle(page)
  await expect(ownerLink(page)).toHaveCount(0)
})

test('old approval resolved before coalesced native toggle cannot insert a link',async({page})=>{
  let denials=0
  await page.route('**/api/owner/control',async route=>{
    await route.fulfill({status:403,json:{error:'denied'}});denials++
  })
  await page.goto('/tests/fixtures/owner-menu.html')
  await page.evaluate(()=>window.deferNextMenuAccess())
  await openMenu(page)
  await expect.poll(()=>page.evaluate(()=>window.menuDeferredStarted)).toBe(true)
  await page.evaluate(()=>{
    const menu=document.querySelector('details.fv-platform-account')
    menu.open=false;menu.open=true
    window.resolveDeferredMenuAccess()
  })
  await expect.poll(()=>denials).toBe(1)
  await settle(page)
  expect(await page.evaluate(()=>window.menuOwnerInsertions)).toBe(0)
  await expect(ownerLink(page)).toHaveCount(0)
})

test('same-task summary close and reopen requests a fresh authorization',async({page})=>{
  let requests=0
  await page.route('**/api/owner/control',route=>{requests++;return route.fulfill({json:approved})})
  await page.goto('/tests/fixtures/owner-menu.html')
  await openMenu(page)
  await expect(ownerLink(page)).toBeVisible()
  await page.evaluate(()=>{const summary=document.querySelector('details.fv-platform-account summary');summary.click();summary.click()})
  await expect.poll(()=>requests).toBe(2)
  await expect(ownerLink(page)).toBeVisible()
})

for(const event of ['USER_UPDATED','PASSWORD_RECOVERY']){
  test(`${event} invalidates the current visibility approval before recheck completes`,async({page})=>{
    let release,requests=0,denials=0
    const pending=new Promise(resolve=>{release=resolve})
    await page.route('**/api/owner/control',async route=>{
      requests++
      if(requests===1) return route.fulfill({json:approved})
      await pending
      await route.fulfill({status:403,json:{error:'denied'}});denials++
    })
    await page.goto('/tests/fixtures/owner-menu.html')
    await openMenu(page)
    await expect(ownerLink(page)).toBeVisible()
    await page.evaluate(event=>window.emitMenuTestAuthEvent(event),event)
    await expect.poll(()=>requests).toBe(2)
    await expect(ownerLink(page)).toHaveCount(0)
    release()
    await expect.poll(()=>denials).toBe(1)
    await settle(page)
    await expect(ownerLink(page)).toHaveCount(0)
  })
}

test('sign-out unmount followed by sign-in remains closed until actually reopened',async({page})=>{
  let requests=0
  await page.route('**/api/owner/control',route=>{requests++;return route.fulfill({json:approved})})
  await page.goto('/tests/fixtures/owner-menu.html')
  await openMenu(page)
  await expect(ownerLink(page)).toBeVisible()
  await page.evaluate(()=>{window.emitMenuTestAuthEvent('SIGNED_OUT');window.setMenuTestAccount(null,null)})
  await expect(page.getByText('Browsing as a guest')).toBeVisible()
  await page.evaluate(({session,profile})=>window.setMenuTestAccount(session,profile),
    {session:session(owner,'fixture.owner.token'),profile:profile(owner,'owner')})
  await expect(page.locator('details.fv-platform-account')).not.toHaveAttribute('open','')
  await settle(page)
  expect(requests).toBe(1)
  await expect(ownerLink(page)).toHaveCount(0)
  await openMenu(page)
  await expect(ownerLink(page)).toBeVisible()
  expect(requests).toBe(2)
})

test('batched sign-out and same-account restoration closes the menu',async({page})=>{
  let requests=0
  await page.route('**/api/owner/control',route=>{requests++;return route.fulfill({json:approved})})
  await page.goto('/tests/fixtures/owner-menu.html')
  await openMenu(page)
  await expect(ownerLink(page)).toBeVisible()
  await page.evaluate(({session,profile})=>{
    window.emitMenuTestAuthEvent('SIGNED_OUT')
    window.setMenuTestAccount(null,null)
    window.setMenuTestAccount(session,profile)
    window.emitMenuTestAuthEvent('SIGNED_IN')
  },{session:session(owner,'fixture.owner.token'),profile:profile(owner,'owner')})
  await expect(page.locator('details.fv-platform-account')).not.toHaveAttribute('open','')
  await settle(page)
  expect(requests).toBe(1)
  await expect(ownerLink(page)).toHaveCount(0)
  await openMenu(page)
  await expect(ownerLink(page)).toBeVisible()
  expect(requests).toBe(2)
})

test('keyboard Enter and Space open the menu and Escape closes and restores focus',async({page})=>{
  await page.route('**/api/owner/control',route=>route.fulfill({json:approved}))
  await page.goto('/tests/fixtures/owner-menu.html')
  const summary=page.getByLabel(/^Open your Fameverse account:/)
  await summary.focus()
  await page.keyboard.press('Enter')
  await expect(ownerLink(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('details.fv-platform-account')).not.toHaveAttribute('open','')
  await expect(summary).toBeFocused()
  await page.keyboard.press('Space')
  await expect(ownerLink(page)).toBeVisible()
})

test('profile A to B to the same A object never reuses the original approval',async({page})=>{
  let requests=0,denials=0
  await page.route('**/api/owner/control',async route=>{
    requests++
    if(requests===1) return route.fulfill({json:approved})
    await route.fulfill({status:403,json:{error:'denied'}});denials++
  })
  await page.goto('/tests/fixtures/owner-menu.html')
  await openMenu(page)
  await expect(ownerLink(page)).toBeVisible()
  await page.evaluate(({other})=>{window.saveMenuTestProfile();window.setMenuTestProfile({id:other,account_role:'member'})},{other})
  await expect(ownerLink(page)).toHaveCount(0)
  await page.evaluate(()=>window.restoreMenuTestProfile())
  await expect.poll(()=>denials).toBe(1)
  await settle(page)
  await expect(ownerLink(page)).toHaveCount(0)
  expect(requests).toBe(2)
})

test('timeout rejects a late server approval',async({page})=>{
  await page.clock.install()
  await page.goto('/tests/fixtures/owner-menu.html')
  await page.evaluate(()=>window.deferNextMenuAccess())
  await openMenu(page)
  await expect.poll(()=>page.evaluate(()=>window.menuDeferredStarted)).toBe(true)
  await page.clock.fastForward(10001)
  await page.evaluate(()=>window.resolveDeferredMenuAccess())
  await page.evaluate(()=>window.awaitMenuFetchProcessing(false))
  await page.clock.runFor(100)
  await expect(ownerLink(page)).toHaveCount(0)
})
