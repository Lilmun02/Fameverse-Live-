import {test,expect} from '@playwright/test'
test.use({serviceWorkers:'block'})

const self='00000000-0000-4000-8000-000000000001'

// Test-only network: every Supabase call is answered locally; nothing reaches production.
async function signIn(page,{policy=[{user_id:self,policy_version:'2026-10',decision:'accepted'}],program=[],draft=null,onDraft,stripe,liveRoom,beforeLiveRoom,calls=[]}={}){
  const user={id:self,aud:'authenticated',role:'authenticated',email:'reader@example.test',app_metadata:{},user_metadata:{}}
  const jwt=[{alg:'HS256',typ:'JWT'},{sub:self,role:'authenticated',exp:Math.floor(Date.now()/1000)+3600},'local-test'].map(x=>Buffer.from(JSON.stringify(x)).toString('base64url')).join('.')
  let stored=draft
  await page.route('https://*.supabase.co/**',async route=>{
    const req=route.request(),url=new URL(req.url()),name=url.pathname.split('/').pop()
    let data=[]
    if(name==='token')data={access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'local-fixture',user}
    if(name==='user')data=user
    if(name==='profiles')data=url.searchParams.get('id')?.includes(self)?{id:self,display_name:'Reader'}:[]
    if(name==='app_update_notices')data=[{id:'n1',title:'Version 2 is here',summary:'Faster loading.',version_label:'v2.0',published_at:'2026-12-03T10:00:00Z'},{id:'n2',title:'Older update',summary:'Earlier notes.',published_at:'2026-11-01T10:00:00Z'}]
    if(name==='get_first_verse_activity_status_v2')data=program
    if(name==='beta_coin_wallets')data={user_id:self,balance:1004}
    if(name==='record_beta_test_mission'){calls.push(req.postDataJSON());data=null}
    if(name==='stripe-checkout-session'){const body=req.postDataJSON();calls.push(body);data=body.action==='config'?stripe:{error:'not in test'}}
    if(name==='get_my_fameverse_policy_status')data=policy
    if(name==='live_rooms'&&req.method()==='POST'&&liveRoom){await beforeLiveRoom?.();data=liveRoom}
    if(name==='creator_live_drafts'){
      if(req.method()==='POST'){const body=req.postDataJSON();onDraft?.(body);stored={title:body.title,goal:body.goal,wishlist_gift_ids:body.wishlist_gift_ids,updated_at:body.updated_at};data=stored}
      else data=stored
      if(!data)return route.fulfill({status:406,json:{code:'PGRST116',message:'none'}})
    }
    await route.fulfill({json:data})
  })
  await page.goto('/')
  await page.getByLabel('Email',{exact:true}).fill('reader@example.test')
  await page.getByLabel('Password',{exact:true}).fill('local-test-only')
  await page.getByRole('button',{name:'Sign in',exact:true}).click()
  return page.getByRole('navigation',{name:'Primary'})
}


test('no floating feedback launcher; Report a problem opens the private beta report',async({page})=>{
  const nav=await signIn(page)
  await expect(page.locator('.beta-feedback-launcher:visible')).toHaveCount(0)
  await nav.getByRole('button',{name:'Profile',exact:true}).click()
  await page.getByRole('button',{name:'Settings',exact:true}).click()
  await expect(page.getByRole('button',{name:/Terms of Service/})).toHaveCount(0)
  await page.getByRole('button',{name:/Report a problem/}).click()
  await expect(page.getByRole('dialog')).toBeVisible()
})

test('Settings Fame Coins opens the real Stripe store and never fakes a purchase',async({page})=>{
  const calls=[]
  const nav=await signIn(page,{calls,stripe:{checkout_enabled:true,environment:'test',packs:[{id:'coins_500',coins:500,price_cents:499,currency:'usd'},{id:'bad',coins:0,price_cents:99}]}})
  await nav.getByRole('button',{name:'Profile',exact:true}).click()
  await page.getByRole('button',{name:'Settings',exact:true}).click()
  await page.getByTestId('settings-coin-store').click()
  await expect(page.getByRole('heading',{name:'Buy Fame Coins'})).toBeVisible()
  await expect(page.getByTestId('coin-store-balance')).toHaveText('1,004')
  await expect(page.getByText('Fame Coins · $4.99')).toBeVisible()
  await expect(page.locator('.fv-coin-pack')).toHaveCount(1)
  await expect(page.getByText('Test checkout')).toBeVisible()
  expect(calls.filter(c=>c.action==='create')).toHaveLength(0)
})

test('Settings Safety & legal lists the four native policies and opens a document',async({page})=>{
  const nav=await signIn(page)
  await nav.getByRole('button',{name:'Profile',exact:true}).click()
  await page.getByRole('button',{name:'Settings',exact:true}).click()
  await page.getByRole('button',{name:/Safety & legal/}).click()
  for(const t of ['Terms of Use','Privacy Notice','Community Standards','Creator Beta Terms'])await expect(page.getByRole('button',{name:new RegExp(t)})).toBeVisible()
  await expect(page.getByText(/Signed — thank you/)).toBeVisible()
  await page.getByRole('button',{name:/Community Standards/}).click()
  await expect(page.getByRole('heading',{name:'Fameverse Community Standards',exact:true})).toBeVisible()
})

test('First Verse shows five activity requirements and never records old browse missions',async({page})=>{
  const calls=[]
  const nav=await signIn(page,{calls,program:[{mission_version:2,enrolled:true,member_status:'active',completed_required:2,required_total:5,completed_missions:['host_10_comment','open_5_days'],badge_unlocked:false}]})
  await nav.getByRole('button',{name:'Discover',exact:true}).click()
  await nav.getByRole('button',{name:'Profile',exact:true}).click()
  await page.getByRole('button',{name:'Settings',exact:true}).click()
  await page.getByTestId('settings-first-verse').click()
  await expect(page.getByTestId('first-verse-progress-text')).toHaveText('2/5 requirements')
  await expect(page.locator('.fv-fv-mission')).toHaveCount(5)
  await expect(page.getByText('Go live for 10 minutes and receive at least one comment.')).toBeVisible()
  await expect(page.getByText('Watch a live for 5 minutes. Giving 10 likes is optional.')).toBeVisible()
  expect(calls.filter(c=>c.p_mission_key)).toHaveLength(0)
})


test('Recharge opened from Wallet returns to Wallet instead of losing navigation context',async({page})=>{
  const nav=await signIn(page,{stripe:{checkout_enabled:false,environment:'test',packs:[]}})
  await nav.getByRole('button',{name:'Profile',exact:true}).click()
  await page.getByRole('button',{name:'Settings',exact:true}).click()
  await page.getByRole('button',{name:/^Wallet /}).click()
  await page.getByRole('button',{name:'Recharge',exact:true}).click()
  await page.getByRole('button',{name:'Back to Wallet',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Wallet',exact:true})).toBeVisible()
  await page.getByRole('button',{name:'← Settings',exact:true}).click()
  await page.getByTestId('settings-coin-store').click()
  await page.getByRole('button',{name:'Back to Settings',exact:true}).click()
  await expect(page.locator('.fv-settings-index')).toBeVisible()
})

test('host F menu shares and copies the exact live room URL', async ({page,baseURL})=>{
  const roomId='00000000-0000-4000-8000-000000000136'
  const title='Private share fixture'
  const room={id:roomId,host_user_id:self,title,status:'live',heartbeat_at:new Date().toISOString(),wishlist_gift_ids:[]}
  let finishRoom
  const pendingRoom=new Promise(resolve=>{finishRoom=resolve})
  await page.routeWebSocket('wss://*.supabase.co/**',()=>{})
  await page.addInitScript(()=>{
    const {document,navigator}=globalThis
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,value:async()=>{
      const canvas=document.createElement('canvas')
      canvas.width=160
      canvas.height=90
      canvas.getContext('2d').fillRect(0,0,160,90)
      return canvas.captureStream(5)
    }})
    Object.defineProperty(navigator,'share',{configurable:true,value:async data=>{globalThis.__qaShare=data}})
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async url=>{globalThis.__qaClipboard=url}}})
  })
  const nav=await signIn(page,{liveRoom:room,beforeLiveRoom:()=>pendingRoom})
  await nav.getByRole('button',{name:'Live',exact:true}).click()
  await page.getByPlaceholder('What is this live about?').fill(title)
  await page.getByRole('button',{name:'Go Live',exact:true}).click()
  const host=page.getByRole('region',{name:'Fameverse Live host room'})
  const share=host.getByRole('button',{name:'Share Live',exact:true})
  try {
    await host.getByRole('button',{name:'Open F menu'}).click()
    await expect(share).toBeDisabled()
  } finally {
    finishRoom()
  }
  await expect(share).toBeEnabled()
  await share.click()
  const exact=new URL('/?live='+roomId,baseURL).toString()
  await expect.poll(()=>page.evaluate(()=>globalThis.__qaShare?.url)).toBe(exact)
  expect(await page.evaluate(()=>globalThis.__qaShare?.title)).toBe(title)
  await page.evaluate(()=>Object.defineProperty(globalThis.navigator,'share',{configurable:true,value:undefined}))
  await share.click()
  await expect.poll(()=>page.evaluate(()=>globalThis.__qaClipboard)).toBe(exact)
})
