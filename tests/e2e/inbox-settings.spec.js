import {test,expect} from '@playwright/test'
test.use({serviceWorkers:'block'})

const self='00000000-0000-4000-8000-000000000001'

// Test-only network: every Supabase call is answered locally; nothing reaches production.
async function signIn(page,{policy=[{user_id:self,policy_version:'2026-10',decision:'accepted'}],program=[],draft=null,onDraft,onDailyOpen}={}){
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
    if(name==='record_daily_open'&&onDailyOpen)return onDailyOpen(route)
    if(name==='get_first_verse_activity_status_v2')data=program
    if(name==='get_my_fameverse_policy_status')data=policy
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

test('Inbox lists private system notices newest first with persistent read state',async({page})=>{
  const nav=await signIn(page,{program:[{mission_version:2,enrolled:true,member_status:'earned',completed_required:5,required_total:5,completed_missions:['host_10_comment','watch_5_likes_10','story_12h','cohost_10_or_host_30','open_5_days'],badge_unlocked:true,badge_unlocked_at:'2026-12-04T09:00:00Z'}]})
  await nav.getByRole('button',{name:'Profile',exact:true}).click()
  await expect(page.getByRole('button',{name:'Inbox, 3 unread'})).toBeVisible()
  await page.getByRole('button',{name:'Inbox, 3 unread'}).click()
  const items=page.locator('.fv-inbox-list strong')
  await expect(items).toHaveText(['First Verse unlocked','Version 2 is here','Older update'])
  await expect(page.getByText('3 unread.')).toBeVisible()
  await page.getByRole('button',{name:'Unread: Version 2 is here'}).click()
  await expect(page.getByText('2 unread.')).toBeVisible()
  await page.reload()
  await nav.getByRole('button',{name:'Inbox',exact:true}).click()
  await expect(page.getByText('2 unread.')).toBeVisible()
  await expect(page.getByRole('button',{name:'Version 2 is here',exact:true})).toBeVisible()
  await page.getByRole('button',{name:'Mark all read'}).click()
  await expect(page.getByText('All caught up.')).toBeVisible()
  await expect(page.getByRole('button',{name:'Mark all read'})).toHaveCount(0)
  await expect(page.getByText('Mutual friends')).toHaveCount(0)
})

test('Inbox shows the policy notice for an unsigned account and opens the review',async({page})=>{
  const nav=await signIn(page,{policy:[{user_id:self,policy_version:'2026-10',decision:'unsigned',requires_support:false,can_use_restricted:true,notice_ends_at:'2026-12-14T00:00:00Z'}]})
  await nav.getByRole('button',{name:'Inbox',exact:true}).click()
  const card=page.getByTestId('inbox-policy')
  await expect(card.getByText('Policy response needed')).toBeVisible()
  await card.getByRole('button',{name:'Review agreement'}).click()
  await expect(page.getByRole('heading',{name:'Safety & legal'})).toBeVisible()
  await expect(page.getByText('Awaiting your signature.')).toBeVisible()
})

test('Inbox hides the policy notice for an accepted account and rejects a mismatched record',async({page})=>{
  const nav=await signIn(page,{policy:[{user_id:'00000000-0000-4000-8000-000000000009',policy_version:'2026-10',decision:'accepted'}]})
  await nav.getByRole('button',{name:'Inbox',exact:true}).click()
  await expect(page.getByRole('alert')).toContainText('temporarily unavailable')
  await expect(page.getByTestId('inbox-policy')).toHaveCount(0)
})

test('Settings removes Live preferences and opens real wallet histories',async({page})=>{
  const nav=await signIn(page)
  await nav.getByRole('button',{name:'Profile',exact:true}).click()
  await page.getByRole('button',{name:'Settings',exact:true}).click()
  await expect(page.getByRole('button',{name:/Live preferences/})).toHaveCount(0)
  await page.getByRole('button',{name:/Gift transaction history/}).click()
  await expect(page.getByRole('heading',{name:'Gift transaction history'})).toBeVisible()
  await expect(page.getByText('No records yet.')).toBeVisible()
  await page.getByRole('button',{name:'Gifted to',exact:true}).click()
  await expect(page.getByRole('button',{name:'Gifted to',exact:true})).toHaveAttribute('aria-pressed','true')
})

test('Notifications settings report real browser permission and never block Inbox delivery',async({page})=>{
  // Mobile emulation has no Notification API; stand in a granted browser permission.
  await page.addInitScript(()=>{globalThis.Notification=class{static permission='granted';static requestPermission(){return Promise.resolve('granted')}}})
  const nav=await signIn(page)
  await nav.getByRole('button',{name:'Profile',exact:true}).click()
  await page.getByRole('button',{name:'Settings',exact:true}).click()
  await page.getByRole('button',{name:/Notifications/}).click()
  await expect(page.getByText('Status: On for this browser')).toBeVisible()
  await expect(page.getByRole('button',{name:'Turn on browser alerts'})).toHaveCount(0)
  await page.getByRole('button',{name:/Open Inbox/}).click()
  await expect(page.getByText('Version 2 is here')).toBeVisible()
})

test('Notifications settings turn on alerts only through the browser permission prompt',async({page})=>{
  await page.addInitScript(()=>{globalThis.__asked=0;globalThis.Notification=class{static permission='default';static requestPermission(){globalThis.__asked++;globalThis.Notification.permission='denied';return Promise.resolve('denied')}}})
  const nav=await signIn(page)
  await nav.getByRole('button',{name:'Profile',exact:true}).click()
  await page.getByRole('button',{name:'Settings',exact:true}).click()
  await page.getByRole('button',{name:/Notifications/}).click()
  await expect(page.getByText('Status: Off')).toBeVisible()
  await page.getByRole('button',{name:'Turn on browser alerts'}).click()
  await expect(page.getByText('Status: Blocked in this browser')).toBeVisible()
  await expect(page.getByText(/allow notifications for this site/)).toBeVisible()
  expect(await page.evaluate(()=>globalThis.__asked)).toBe(1)
})

test('Wallet history retries privately scoped requests and clears old direction results',async({page})=>{
  const nav=await signIn(page)
  await nav.getByRole('button',{name:'Profile',exact:true}).click()
  await page.getByRole('button',{name:'Settings',exact:true}).click()
  let received=0, releaseRetry
  const retryGate=new Promise(resolve=>{releaseRetry=resolve})
  const peer='00000000-0000-4000-8000-000000000009'
  await page.route(url=>url.hostname.endsWith('.supabase.co')&&url.pathname==='/rest/v1/gift_events',async route=>{
    const q=new URL(route.request().url()).searchParams
    if(!q.get('select')?.includes('sender_user_id,recipient_user_id,gift_id'))return route.fallback()
    expect(q.get('limit')).toBe('50')
    if(q.get('recipient_user_id')==='eq.'+self){
      received++
      // Use a terminal PostgREST error: a 503 can be retried automatically by the client
      // before the manual Retry button is available, deadlocking this fixture.
      if(received===1)return route.fulfill({status:400,json:{code:'22000',message:'Fixture query failure'}})
      await retryGate
      return route.fulfill({json:[{id:'received-fixture',sender_user_id:peer,recipient_user_id:self,gift_id:'rose',quantity:1,coins_spent:10,created_at:'2026-12-04T10:00:00Z'}]})
    }
    expect(q.get('sender_user_id')).toBe('eq.'+self)
    return route.fulfill({json:[]})
  })
  try{
    await page.getByRole('button',{name:/Gift transaction history/}).click()
    await expect(page.getByRole('alert')).toContainText('History could not load')
    expect(received).toBe(1)
    await page.getByRole('button',{name:'Retry'}).click()
    await expect(page.getByText('Loading history…')).toBeVisible()
    await expect(page.getByRole('alert')).toHaveCount(0)
    releaseRetry()
    await expect(page.getByText('rose × 1')).toBeVisible()
    await page.getByRole('button',{name:'Gifted to',exact:true}).click()
    await expect(page.getByText('rose × 1')).toHaveCount(0)
    await expect(page.getByText('No records yet.')).toBeVisible()
    expect(received).toBe(2)
  }finally{releaseRetry()}
})

test('Wallet earnings and purchases remain self scoped and never invent missing amounts',async({page})=>{
  const nav=await signIn(page)
  const seen=new Set()
  const stamp='2026-12-04T10:00:00Z'
  await page.route(url=>url.hostname.endsWith('.supabase.co')&&url.pathname==='/rest/v1/creator_earnings_ledger',async route=>{
    const q=new URL(route.request().url()).searchParams
    expect(q.get('creator_user_id')).toBe('eq.'+self)
    expect(q.get('limit')).toBe('50')
    seen.add('earnings')
    return route.fulfill({json:[{id:'qa-ledger',creator_user_id:self,amount_cents:2500,state:'available',source_type:'qa_payout_test',created_at:stamp},{id:'ledger-valid',creator_user_id:self,amount_cents:125,state:'pending',source_type:'gift',created_at:stamp},{id:'ledger-missing',creator_user_id:self,amount_cents:null,state:'pending',source_type:'gift',created_at:stamp}]})
  })
  await page.route(url=>url.hostname.endsWith('.supabase.co')&&url.pathname==='/rest/v1/coin_recharge_orders',async route=>{
    const q=new URL(route.request().url()).searchParams
    expect(q.get('user_id')).toBe('eq.'+self)
    expect(q.get('limit')).toBe('50')
    expect(q.get('environment')).toBe('eq.live')
    seen.add('purchases')
    return route.fulfill({json:[{id:'order-valid',user_id:self,amount_cents:199,currency:'usd',coins:100,status:'paid',environment:'live',created_at:stamp},{id:'order-invalid',user_id:self,amount_cents:100,currency:'invalid',coins:null,status:'pending',environment:'live',created_at:stamp},{id:'qa-order',user_id:self,amount_cents:99999,currency:'usd',coins:99999,status:'completed',environment:'test',created_at:stamp}]})
  })
  await nav.getByRole('button',{name:'Profile',exact:true}).click()
  await page.getByRole('button',{name:'Settings',exact:true}).click()
  await page.getByRole('button',{name:/Gift earnings/}).click()
  await expect(page.getByText('$1.25',{exact:true})).toBeVisible()
  await expect(page.getByText('$25.00',{exact:true})).toHaveCount(0)
  await expect(page.getByText(/qa_payout_test/)).toHaveCount(0)
  await expect(page.getByText('Unavailable',{exact:true})).toBeVisible()
  await expect(page.getByText('$0.00',{exact:true})).toHaveCount(0)
  await page.getByRole('button',{name:'← Settings',exact:true}).click()
  await page.getByRole('button',{name:/Gift purchase history/}).click()
  await expect(page.getByText('100 Fame Coins · $1.99',{exact:true})).toBeVisible()
  await expect(page.getByText('Unavailable Fame Coins · Unavailable',{exact:true})).toHaveCount(0)
  await expect(page.getByText(/99,999 Fame Coins/)).toHaveCount(0)
  await expect(page.getByText('$1.25',{exact:true})).toHaveCount(0)
  await expect(page.getByRole('button',{name:'Completed',exact:true})).toHaveAttribute('aria-pressed','true')
  await expect(page.getByText('100 Fame Coins · $1.99',{exact:true})).toBeVisible()
  await expect(page.getByText('Unavailable Fame Coins · Unavailable',{exact:true})).toHaveCount(0)
  await page.getByRole('button',{name:'Other orders',exact:true}).click()
  await expect(page.getByText('Unavailable Fame Coins · Unavailable',{exact:true})).toBeVisible()
  await expect(page.getByText('100 Fame Coins · $1.99',{exact:true})).toHaveCount(0)
  await expect(page.getByText(/99,999 Fame Coins/)).toHaveCount(0)
  expect([...seen].sort()).toEqual(['earnings','purchases'])
})

test('Wallet history fails closed when a response contains another account',async({page})=>{
  const nav=await signIn(page)
  const peer='00000000-0000-4000-8000-000000000009'
  const stamp='2026-12-04T10:00:00Z'
  const cases=[
    {table:'creator_earnings_ledger',button:/Gift earnings/,field:'creator_user_id',own:{id:'own-ledger',amount_cents:125,state:'pending',source_type:'gift'},foreign:{id:'foreign-ledger',amount_cents:98765,state:'pending',source_type:'gift'},secret:'$987.65'},
    {table:'coin_recharge_orders',button:/Gift purchase history/,field:'user_id',own:{id:'own-order',amount_cents:199,currency:'usd',coins:100,status:'paid'},foreign:{id:'foreign-order',amount_cents:87654,currency:'usd',coins:900,status:'paid'},secret:'900 Fame Coins · $876.54'},
    {table:'gift_events',button:/Gift transaction history/,field:'recipient_user_id',own:{id:'own-gift',sender_user_id:peer,gift_id:'rose',quantity:1,coins_spent:10},foreign:{id:'foreign-gift',sender_user_id:peer,gift_id:'foreign-private-gift',quantity:1,coins_spent:20},secret:'foreign-private-gift × 1'}
  ]
  await nav.getByRole('button',{name:'Profile',exact:true}).click()
  await page.getByRole('button',{name:'Settings',exact:true}).click()
  for(const c of cases){
    let count=0
    const match=url=>url.hostname.endsWith('.supabase.co')&&url.pathname==='/rest/v1/'+c.table
    const handler=async route=>{
      const q=new URL(route.request().url()).searchParams
      if(q.get(c.field)!=='eq.'+self)return route.fallback()
      count++
      expect(q.get('select').split(',')).toContain(c.field)
      return route.fulfill({json:[{...c.own,[c.field]:self,created_at:stamp},{...c.foreign,[c.field]:peer,created_at:stamp}]})
    }
    await page.route(match,handler)
    await page.getByRole('button',{name:c.button}).click()
    await expect(page.getByRole('alert')).toContainText('History could not load')
    await expect(page.getByText(c.secret,{exact:true})).toHaveCount(0)
    expect(count).toBeGreaterThan(0)
    await page.getByRole('button',{name:'← Settings',exact:true}).click()
    await page.unroute(match,handler)
  }
})

test('Live setup draft survives Settings removal and reload without starting a stream',async({page})=>{
  const writes=[]
  const nav=await signIn(page,{
    draft:{title:'Saved live title',goal:'Saved live goal',wishlist_gift_ids:['welcome-to-fameverse'],updated_at:'2026-12-04T10:00:00Z'},
    onDraft:body=>writes.push(body)
  })
  await nav.getByRole('button',{name:'Profile',exact:true}).click()
  await page.getByRole('button',{name:'Settings',exact:true}).click()
  await expect(page.getByRole('button',{name:/Live preferences/})).toHaveCount(0)
  await nav.getByRole('button',{name:'Live',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Set up your live'})).toBeVisible()
  const title=page.getByPlaceholder('What is this live about?')
  const goal=page.getByPlaceholder('Example: 1,000 likes or 20 gifts')
  const wishlist=page.getByRole('group',{name:'Wishlist gifts'})
  const welcome=wishlist.getByRole('button',{name:/Welcome to Fameverse/})
  const dragon=wishlist.getByRole('button',{name:/Ember Dragon/})
  await expect(title).toHaveValue('Saved live title')
  await expect(goal).toHaveValue('Saved live goal')
  await expect(welcome).toHaveAttribute('aria-pressed','true')
  expect(writes).toHaveLength(0)
  await title.fill('Updated live title')
  await goal.fill('Updated live goal')
  await welcome.click()
  await dragon.click()
  await expect.poll(()=>writes.at(-1)).toMatchObject({
    user_id:self,title:'Updated live title',goal:'Updated live goal',wishlist_gift_ids:['ember-dragon']
  })
  expect(writes.every(body=>body.user_id===self)).toBe(true)
  await page.reload()
  await nav.getByRole('button',{name:'Live',exact:true}).click()
  await expect(title).toHaveValue('Updated live title')
  await expect(goal).toHaveValue('Updated live goal')
  await expect(welcome).toHaveAttribute('aria-pressed','false')
  await expect(dragon).toHaveAttribute('aria-pressed','true')
  await expect(page.getByRole('button',{name:'Go Live',exact:true})).toBeEnabled()
})

test('Browser alerts enabled after sign-in start polling without reloading and respect revocation',async({page})=>{
  await page.addInitScript(()=>{
    globalThis.Notification=class{
      static permission='default'
      static requestPermission(){this.permission='granted';return Promise.resolve('granted')}
    }
    const original=globalThis.setInterval.bind(globalThis)
    globalThis.setInterval=(callback,delay,...args)=>{
      if(delay===300000)globalThis.__inboxPoll=()=>callback(...args)
      return original(callback,delay,...args)
    }
  })
  const nav=await signIn(page)
  await nav.getByRole('button',{name:'Inbox',exact:true}).click()
  await expect(page.getByText('Version 2 is here',{exact:true})).toBeVisible()
  await nav.getByRole('button',{name:'Profile',exact:true}).click()
  await page.getByRole('button',{name:'Settings',exact:true}).click()
  await page.getByRole('button',{name:/Notifications/}).click()
  await expect(page.getByText('Status: Off',{exact:true})).toBeVisible()
  await expect.poll(()=>page.evaluate(()=>typeof globalThis.__inboxPoll)).toBe('function')
  let polls=0
  await page.route(url=>url.hostname.endsWith('.supabase.co')&&url.pathname==='/rest/v1/app_update_notices',async route=>{
    polls++
    return route.fulfill({json:[{id:'late-notice',title:'New maintenance notice',summary:'Maintenance details.',published_at:'2026-12-12T10:00:00Z'}]})
  })
  await page.getByRole('button',{name:'Turn on browser alerts'}).click()
  await expect(page.getByText('Status: On for this browser')).toBeVisible()
  await page.evaluate(()=>globalThis.__inboxPoll())
  await expect.poll(()=>polls).toBeGreaterThan(0)
  await page.evaluate(()=>{globalThis.Notification.permission='denied';globalThis.dispatchEvent(new Event('focus'))})
  await expect(page.getByText('Status: Blocked in this browser')).toBeVisible()
  const before=polls
  await page.evaluate(()=>globalThis.__inboxPoll())
  await page.getByRole('button',{name:/Open Inbox/}).click()
  await expect(page.getByText('New maintenance notice',{exact:true})).toBeVisible()
  expect(polls).toBe(before)
})

test('Inbox hides previously loaded private notices if a refreshed policy record mismatches the session',async({page})=>{
  const nav=await signIn(page,{program:[{mission_version:2,enrolled:true,member_status:'earned',completed_required:5,required_total:5,completed_missions:['host_10_comment','watch_5_likes_10','story_12h','cohost_10_or_host_30','open_5_days'],badge_unlocked:true,badge_unlocked_at:'2026-12-04T09:00:00Z'}]})
  await nav.getByRole('button',{name:'Inbox',exact:true}).click()
  await expect(page.getByText('First Verse unlocked',{exact:true})).toBeVisible()
  const match=url=>url.hostname.endsWith('.supabase.co')&&url.pathname==='/rest/v1/rpc/get_my_fameverse_policy_status'
  const wrong=route=>route.fulfill({json:[{user_id:'00000000-0000-4000-8000-000000000009',policy_version:'2026-10',decision:'accepted'}]})
  await page.route(match,wrong)
  await page.getByRole('button',{name:'Refresh inbox'}).click()
  await expect(page.getByRole('alert')).toContainText('temporarily unavailable')
  await expect(page.getByText('First Verse unlocked',{exact:true})).toHaveCount(0)
  await expect(page.getByTestId('inbox-policy')).toHaveCount(0)
  await expect(page.getByRole('button',{name:'Mark all read'})).toHaveCount(0)
  await page.unroute(match,wrong)
  await page.getByRole('button',{name:'Retry',exact:true}).click()
  await expect(page.getByText('First Verse unlocked',{exact:true})).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
})


test('Foreground return retries a failed daily open without duplicate same-day credit',async({page})=>{
  let attempts=0,accepted=0
  const nav=await signIn(page,{onDailyOpen:route=>{
    attempts++
    if(attempts===1)return route.fulfill({status:503,json:{message:'temporary failure'}})
    accepted++
    return route.fulfill({json:null})
  }})
  await expect(nav).toBeVisible()
  await expect.poll(()=>attempts).toBeGreaterThan(0)
  await page.evaluate(()=>globalThis.dispatchEvent(new Event('focus')))
  await expect.poll(()=>accepted).toBe(1)
  await page.evaluate(()=>{globalThis.dispatchEvent(new Event('focus'));globalThis.dispatchEvent(new Event('online'))})
  await expect.poll(()=>attempts).toBe(2)
})


test('Wallet displays reconciled totals and real earnings without exposing funding labels',async({page})=>{
  const nav=await signIn(page)
  await page.route(url=>url.pathname.endsWith('/rpc/get_my_coin_funding_breakdown'),route=>route.fulfill({json:[{total_balance:1100,cash_backed_coins:100,promo_coins:1000}]}))
  await page.route(url=>url.pathname.endsWith('/rpc/get_creator_payout_summary'),route=>route.fulfill({json:[{withdrawable_cents:25}]}))
  await page.route(url=>url.pathname.endsWith('/rpc/get_creator_coin_exchange_history'),route=>route.fulfill({json:[]}))
  await nav.getByRole('button',{name:'Profile',exact:true}).click()
  await page.getByRole('button',{name:'Settings',exact:true}).click()
  await page.getByRole('button',{name:/^Wallet /}).click()
  await expect(page.getByTestId('wallet-total')).toHaveText('1,100')
  await expect(page.getByTestId('wallet-purchased')).toHaveText('100')
  await expect(page.getByTestId('wallet-earnings')).toHaveText('$0.25')
  await expect(page.getByRole('button',{name:/Exchange/})).toHaveCount(0)
  await expect(page.getByText(/promotional/i)).toHaveCount(0)
})


test('Confirmed policy signature removes the Inbox notice without reloading',async({page})=>{
  const unsigned={user_id:self,policy_version:'2026-10',decision:'unsigned',requires_support:false,can_use_restricted:true}
  const nav=await signIn(page,{policy:[unsigned]})
  let decision='unsigned',writes=0
  await page.route(url=>url.pathname.endsWith('/rpc/get_my_fameverse_policy_status'),route=>route.fulfill({json:[{...unsigned,decision}]}))
  await page.route(url=>url.pathname.endsWith('/rest/v1/policy_acceptances'),route=>{
    expect(route.request().postDataJSON()).toMatchObject({user_id:self,policy_version:'2026-10',decision:'accepted'})
    writes++;decision='accepted'
    return route.fulfill({status:201,body:''})
  })
  await nav.getByRole('button',{name:'Inbox',exact:true}).click()
  await page.getByTestId('inbox-policy').getByRole('button',{name:'Review agreement'}).click()
  await page.getByLabel('I have read and agree to these policies').check()
  await page.getByRole('button',{name:'Accept policy',exact:true}).click()
  await expect(page.getByText(/Signed — thank you/)).toBeVisible()
  expect(writes).toBe(1)
  await nav.getByRole('button',{name:'Inbox',exact:true}).click()
  await expect(page.getByTestId('inbox-policy')).toHaveCount(0)
})


test('Settings index keeps one grouped accessible route per item and no horizontal overflow',async({page})=>{
  const nav=await signIn(page)
  await nav.getByRole('button',{name:'Profile',exact:true}).click()
  await page.getByRole('button',{name:'Settings',exact:true}).click()
  const index=page.locator('.fv-settings-index')
  await expect(index.getByRole('heading',{name:'Settings',exact:true})).toBeVisible()
  await expect(index.locator('.fv-settings-group')).toHaveCount(6)
  await expect(index.getByRole('button',{name:'Recharge',exact:true})).toHaveCount(1)
  await expect(index.getByRole('button',{name:'Gift purchase history',exact:true})).toHaveCount(1)
  await expect(index.getByRole('button',{name:/Live preferences/})).toHaveCount(0)
  expect(await index.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true)
  expect(await index.evaluate(el=>!el.matches('.panel,.full-panel,.account-panel'))).toBe(true)
  const scroll=page.locator('main.fv-settings-scroll')
  await expect(scroll).toHaveCount(1)
  await scroll.evaluate(el=>{el.scrollTop=el.scrollHeight})
  const last=index.getByRole('button',{name:'Sign out',exact:true})
  await expect(last).toBeInViewport()
  const bottom=await last.boundingBox(),navBox=await nav.boundingBox()
  expect(bottom.y+bottom.height).toBeLessThanOrEqual(navBox.y+1)
  await scroll.evaluate(el=>{el.scrollTop=0})
  await index.getByRole('button',{name:'Back to Profile'}).click()
  await expect(page.getByRole('button',{name:'Settings',exact:true})).toBeVisible()
})


test('Owner earnings and withdrawal history remain available when bank service fails',async({page})=>{
  const nav=await signIn(page)
  await page.route(url=>url.pathname.endsWith('/rest/v1/account_roles'),route=>route.fulfill({json:{role:'owner'}}))
  await page.route(url=>url.pathname.endsWith('/rpc/get_creator_payout_summary'),route=>route.fulfill({json:[{withdrawable_cents:3456,pending_cents:100,reserved_cents:200,paid_cents:3000,minimum_payout_cents:2500,verification_status:'verified'}]}))
  await page.route(url=>url.pathname.endsWith('/rpc/get_creator_payout_requests_v2'),route=>route.fulfill({json:[{payout_id:'real',amount_cents:3000,status:'paid',is_qa:false,payout_environment:'live'},{payout_id:'qa',amount_cents:99999,status:'paid',is_qa:true,payout_environment:'live'}]}))
  await page.route(url=>url.pathname.endsWith('/functions/v1/stripe-us-payout'),route=>route.fulfill({status:400,json:{error:'fixture unavailable'}}))
  await nav.getByRole('button',{name:'Profile',exact:true}).click()
  await page.getByRole('button',{name:'Settings',exact:true}).click()
  await page.getByRole('button',{name:'Withdrawals',exact:true}).click()
  await expect(page.getByTestId('withdrawal-available')).toHaveText('$34.56')
  await expect(page.getByText('Bank connection is temporarily unavailable.')).toBeVisible()
  await expect(page.getByText('Withdrawal history', {exact:true})).toBeVisible()
  await expect(page.getByText('$999.99',{exact:true})).toHaveCount(0)
  await expect(page.getByRole('button',{name:/^Withdraw /})).toBeDisabled()
})

test('Settings details use the same scroll owner, compact header and back route',async({page})=>{
  const nav=await signIn(page)
  await nav.getByRole('button',{name:'Profile',exact:true}).click()
  await page.getByRole('button',{name:'Settings',exact:true}).click()
  for(const route of [
    {button:/^Wallet /,title:'Wallet'},
    {button:/Gift purchase history/,title:'Gift purchase history'},
    {button:/Gift earnings/,title:'Gift earnings'},
    {button:/Gift transaction history/,title:'Gift transaction history'},
    {button:/Account & security/,title:'Account details'},
    {button:/^Privacy$/,title:'Privacy'},
    {button:/^Notifications$/,title:'Notifications'},
    {button:/Gifter level/,title:'Gift badges'},
  ]){
    await page.locator('.fv-settings-index').getByRole('button',{name:route.button}).click()
    const detail=page.locator('main.fv-settings-scroll > .fv-settings-page')
    await expect(detail.getByRole('heading',{name:route.title,exact:true})).toBeVisible()
    expect(await detail.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&!el.matches('.panel,.account-panel'))).toBe(true)
    await detail.getByRole('button',{name:'← Settings',exact:true}).click()
    await expect(page.locator('.fv-settings-index')).toBeVisible()
  }
})


test('Creator verification uses server thresholds and does not bypass First Verse',async({page})=>{
  const nav=await signIn(page)
  await page.route(url=>url.pathname.endsWith('/rpc/get_creator_verification_progress'),route=>route.fulfill({json:[{verification_status:'unverified',follower_count:100,follower_requirement:100,eligible_received_coins:500000,received_coins_requirement:500000,eligible:true}]}))
  await page.route(url=>url.pathname.endsWith('/rpc/get_creator_verification_gate_v2'),route=>route.fulfill({json:true}))
  await page.route(url=>url.pathname.endsWith('/rpc/get_first_verse_activity_status_v2'),route=>route.fulfill({json:[{mission_version:2,enrolled:true,member_status:'active',completed_required:1,required_total:5,completed_missions:['open_5_days'],badge_unlocked:false}]}))
  await nav.getByRole('button',{name:'Profile',exact:true}).click()
  await page.getByRole('button',{name:'Settings',exact:true}).click()
  await page.getByRole('button',{name:'Creator verification',exact:true}).click()
  await expect(page.getByTestId('creator-verification-status')).toHaveText('Not verified')
  await expect(page.getByText('100 / 100',{exact:true})).toBeVisible()
  await expect(page.getByRole('button',{name:'Request verification',exact:true})).toBeDisabled()
  await page.getByRole('button',{name:'View First Verse',exact:true}).click()
  await expect(page.getByRole('heading',{name:'First Verse',exact:true})).toBeVisible()
})
