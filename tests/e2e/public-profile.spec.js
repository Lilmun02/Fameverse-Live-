import {test,expect} from '@playwright/test'
test.use({serviceWorkers:'block'})

async function signInFixture(page,path='/',rankings,mutual=false){
  const self='00000000-0000-4000-8000-000000000001', other='00000000-0000-4000-8000-000000000002'
  const person={id:other,display_name:'Profile Fixture',username:'fixture',bio:'A bio from the profile row.',avatar_url:'/icon.svg'}
  const user={id:self,aud:'authenticated',role:'authenticated',email:'reader@example.test',app_metadata:{},user_metadata:{}}
  const extra={...person,id:'00000000-0000-4000-8000-000000000003',display_name:'Outgoing Fixture',username:'outgoing'}
  const split=mutual==='split'
  let outgoing=mutual===true
  const jwt=[{alg:'HS256',typ:'JWT'},{sub:self,role:'authenticated',exp:Math.floor(Date.now()/1000)+3600},'local-test'].map(x=>Buffer.from(JSON.stringify(x)).toString('base64url')).join('.')
  // Test-only network: no production reads, follow writes or user credentials.
  await page.route('https://*.supabase.co/**',async route=>{
    const url=new URL(route.request().url()),name=url.pathname.split('/').pop()
    let data=[]
    if(name==='token')data={access_token:jwt,token_type:'bearer',expires_in:3600,refresh_token:'local-fixture',user}
    if(name==='user')data=user
    if(name==='follows'&&mutual){
      if(route.request().method()==='DELETE')outgoing=false
      else if(route.request().method()==='POST')outgoing=true
      else if([...url.searchParams.values()].some(v=>v.startsWith('gt.')))data=[]
      else data=url.searchParams.has('following_id')?[{follower_id:other}]:[...(outgoing?[{following_id:other}]:[]),...(split?[{following_id:extra.id}]:[])]
    }
    if(name==='profiles')data=url.searchParams.has('id')?(url.searchParams.get('id').includes(self)?{id:self,display_name:'Reader'}:[person]):[person]
    if(split&&name==='profiles'&&url.searchParams.get('id')?.startsWith('in.'))data=[person,extra]
    if(name==='get_profile_social_counts')data=[{follower_count:3,following_count:2,friend_count:1}]
    if(name==='list_active_creator_stories')data=[{creator_user_id:other,story_id:'fixture-story',caption:'Creator-only story',media_type:'photo',media_path:'fixture/photo.jpg',is_mine:false},{creator_user_id:self,story_id:'owner-story',caption:'My own story',media_type:'photo',media_path:'owner/photo.jpg',is_mine:true}]
    if(name==='get_profile_open_streak')data=[route.request().postDataJSON().p_user_id===self?{current_days:1,best_days:9}:{current_days:0,best_days:7}]
    if(name==='get_fameverse_rankings_v2'&&rankings)return rankings(route)
    await route.fulfill({json:data})
  })
  await page.goto(path)
  await page.getByLabel('Email',{exact:true}).fill('reader@example.test')
  await page.getByLabel('Password',{exact:true}).fill('local-test-only')
  await page.getByRole('button',{name:'Sign in',exact:true}).click()
  return person
}

test('creator history, gift activity and notices read from their own backend functions',async({page})=>{
  let refills=0
  page.on('request',req=>{if(req.url().includes('/rpc/refill_beta_wallet'))refills++})
  await signInFixture(page)
  let failed=true
  await page.route('**/rpc/get_creator_live_history',r=>{if(failed){failed=false;return r.fulfill({status:503,json:{message:'Offline'}})}return r.fulfill({json:[{room_id:'test-room',title:'History test room',status:'ended',started_at:'2026-12-01T10:00:00Z',raw_taps:35,gift_count:1}]})})
  await page.route('**/rpc/get_creator_gift_activity',r=>r.fulfill({json:[{gift_event_id:'test-gift',sender_display_name:'Gift fixture',gift_id:'rose',quantity:1,coins_spent:5,created_at:'2026-12-01T10:00:00Z'}]}))
  await page.route('**/app_update_notices?*',r=>r.fulfill({json:[{id:'test-notice',title:'Published fixture notice',summary:'Fixture only'}]}))
  await page.getByRole('navigation',{name:'Primary'}).getByRole('button',{name:'Profile'}).click()
  await page.getByRole('button',{name:/Creator Studio/}).click()
  await page.getByRole('button',{name:/Live history/}).click()
  await page.getByRole('button',{name:'Retry'}).click()
  await expect(page.getByText('History test room')).toBeVisible()
  await page.getByRole('button',{name:/Gift activity/}).click()
  await expect(page.getByText('Gift fixture')).toBeVisible()
  await page.getByRole('button',{name:'← Profile'}).click()
  await page.getByRole('button',{name:'Settings',exact:true}).click()
  await page.getByRole('button',{name:/Notifications/}).click()
  await expect(page.getByText('Browser alerts',{exact:true})).toBeVisible()
  await page.getByRole('button',{name:/Open Inbox/}).click()
  await expect(page.getByText('Published fixture notice')).toBeVisible()
  expect(refills).toBe(0)
})

test('policy review never assumes acceptance and verifies the explicit choice',async({page})=>{
  await signInFixture(page)
  const self='00000000-0000-4000-8000-000000000001'
  let decision='unsigned',writes=0
  await page.route('**/rpc/get_my_fameverse_policy_status',r=>r.fulfill({json:[{user_id:self,policy_version:'2026-10',decision,requires_support:false}]}))
  await page.route('**/policy_acceptances?*',r=>{const body=r.request().postDataJSON();expect(body.user_id).toBe(self);decision=body.decision;writes++;return r.fulfill({status:201,body:''})})
  await page.getByRole('navigation',{name:'Primary'}).getByRole('button',{name:'Profile'}).click()
  await page.getByRole('button',{name:'Settings',exact:true}).click()
  await page.getByRole('button',{name:/Safety & legal/}).click()
  await expect(page.getByText('Awaiting your signature.')).toBeVisible()
  await expect(page.getByRole('button',{name:'Accept policy'})).toBeDisabled()
  expect(writes).toBe(0)
  await page.getByRole('checkbox').check()
  await page.getByRole('button',{name:'Accept policy'}).click()
  await expect(page.getByText(/Signed — thank you/)).toBeVisible()
  expect(writes).toBe(1)
})

test('a creator opens as the full profile; Back restores the Discover search',async({page})=>{
  const person=await signInFixture(page)
  await page.getByRole('button',{name:'Discover',exact:true}).click()
  const search=page.getByRole('searchbox')
  await search.fill('fixture')
  await page.getByRole('button',{name:'View Profile Fixture profile'}).click()
  const profile=page.getByRole('main',{name:'Creator profile'})
  await expect(profile.getByRole('heading',{name:'Profile Fixture'})).toBeVisible()
  const stories=profile.getByRole('region',{name:'Stories',exact:true})
  await expect(stories.getByRole('button',{name:'Add story'})).toHaveCount(0)
  await expect(stories.getByRole('button',{name:'My own story'})).toHaveCount(0)
  await stories.getByRole('button',{name:'Creator-only story'}).click()
  await stories.getByRole('button',{name:'Close story'}).click()
  await expect(profile.getByRole('region',{name:'Daily streak'}).locator('strong')).toHaveText(['0 days','7 days'])
  await expect(profile.locator('.fv-profile-topbar').getByText('Profile',{exact:true})).toHaveCount(0)
  await expect(profile.getByText('A bio from the profile row.')).toBeVisible()
  await expect(profile.getByRole('img',{name:'Profile Fixture profile'})).toHaveAttribute('src',person.avatar_url)
  await expect.poll(()=>profile.locator('img').evaluate(img=>img.naturalWidth)).toBeGreaterThan(0)
  await expect(profile.locator('.fv-profile-cover')).toHaveCount(0)
  const image=await profile.locator('img').boundingBox(), frame=await profile.boundingBox()
  expect(Math.abs(image.x+image.width/2-frame.x-frame.width/2)).toBeLessThan(2)
  await expect(profile.locator('.fv-profile-stats span')).toHaveText(['Following','Followers'])
  expect((await profile.locator('.fv-profile-stats').boundingBox()).y).toBeGreaterThan(image.y+image.height)
  await expect(profile.getByRole('button',{name:'Settings'})).toHaveCount(0)
  await expect(profile.getByRole('button',{name:/edit|studio|sign out/i})).toHaveCount(0)
  await expect(profile.getByRole('button',{name:'Follow',exact:true})).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect((await profile.boundingBox()).height).toBeGreaterThanOrEqual(page.viewportSize().height-1)
  await profile.getByRole('button',{name:'Back to previous screen'}).click()
  await expect(search).toHaveValue('fixture')
  await expect(profile).toHaveCount(0)
  await page.getByRole('navigation',{name:'Primary'}).getByRole('button',{name:'Profile',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Reader'})).toBeVisible()
  const mine=page.getByRole('region',{name:'Stories',exact:true})
  await expect(mine.getByRole('button',{name:'My own story'})).toBeVisible()
  await expect(mine.getByRole('button',{name:'Creator-only story'})).toHaveCount(0)
  await mine.getByRole('button',{name:'Add story'}).click()
  await expect(mine.getByLabel('Photo or video')).toBeVisible()
  await mine.getByRole('button',{name:'Cancel'}).click()
  await expect(page.getByRole('region',{name:'Daily streak'}).locator('strong')).toHaveText(['1 day','9 days'])
  await expect(page.locator('.fv-profile-topbar').getByText('Profile',{exact:true})).toHaveCount(0)
  await expect(page.getByRole('button',{name:'Settings',exact:true})).toBeVisible()
  await expect(page.getByRole('button',{name:/edit profile/i})).toHaveCount(0)
  await expect(page.locator('.fv-profile-stats span')).toHaveText(['Following','Followers'])
  for(const name of ['Following','Followers']){
    await page.locator('.fv-profile-stats').getByRole('button',{name:new RegExp(name)}).click()
    await expect(page.getByRole('region',{name,exact:true})).toBeVisible()
    await page.getByRole('button',{name:'Done',exact:true}).click()
  }
  await page.getByRole('button',{name:'Settings',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Settings',exact:true})).toBeVisible()
  await page.getByRole('button',{name:/Edit profile/}).click()
  await expect(page.getByText('Change photo',{exact:true})).toBeVisible()
})

test('a story posted in Home survives a reload and opens on the owner profile',async({page})=>{
  await signInFixture(page)
  const self='00000000-0000-4000-8000-000000000001'
  const caption='Round-trip test story'
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/r+UAAAAASUVORK5CYII=','base64')
  let uploaded='',story=null,profileReads=0
  await page.route('https://*.supabase.co/**',async route=>{
    const url=new URL(route.request().url()),resource=url.pathname.split('/').pop()
    if(resource==='get_my_fameverse_policy_status')return route.fulfill({json:[{user_id:self,policy_version:'2026-10',decision:'accepted'}]})
    if(url.pathname.startsWith('/storage/v1/object/fameverse-stories/')){
      uploaded=url.pathname.split('fameverse-stories/')[1]
      expect(uploaded.startsWith(self+'/')).toBe(true)
      return route.fulfill({json:{Key:'fameverse-stories/'+uploaded}})
    }
    if(resource==='create_creator_story'){
      const args=route.request().postDataJSON()
      expect(args).toEqual({p_media_path:uploaded,p_caption:caption,p_media_type:'photo'})
      story={story_id:'test-new',creator_user_id:self,caption,media_type:'photo',media_path:uploaded,is_mine:true}
      return route.fulfill({json:[story]})
    }
    if(resource==='list_active_creator_stories'){
      if(url.searchParams.get('creator_user_id')==='eq.'+self)profileReads++
      return route.fulfill({json:story?[story]:[]})
    }
    if(uploaded&&url.pathname==='/storage/v1/object/public/fameverse-stories/'+uploaded)return route.fulfill({contentType:'image/png',body:png})
    return route.fallback()
  })
  await page.getByRole('tab',{name:'Stories',exact:true}).click()
  await page.getByLabel('Photo or video').setInputFiles({name:'test.png',mimeType:'image/png',buffer:png})
  await page.getByLabel('Caption').fill(caption)
  await page.getByRole('button',{name:'Post story'}).click()
  await expect(page.getByText('Your story is live.')).toBeVisible()
  const openOwn=()=>page.getByRole('navigation',{name:'Primary'}).getByRole('button',{name:'Profile',exact:true}).click()
  await openOwn()
  await expect(page.getByRole('button',{name:caption})).toBeVisible()
  await page.reload()
  await openOwn()
  await page.getByRole('button',{name:caption}).click()
  await expect.poll(()=>page.getByRole('img',{name:caption}).evaluate(el=>el.naturalWidth)).toBe(1)
  expect(profileReads).toBeGreaterThanOrEqual(2)
})

test('mutual follow shows Following on a profile and visitor lists stay private',async({page})=>{
  await signInFixture(page,'/',null,true)
  await page.getByRole('button',{name:'Discover',exact:true}).click()
  await page.getByRole('button',{name:'View Profile Fixture profile'}).click()
  const profile=page.getByRole('main',{name:'Creator profile'})
  await expect(profile.locator('.fv-profile-stats span')).toHaveText(['Following','Followers'])
  await expect(profile.getByRole('button',{name:'Friends',exact:true})).toHaveCount(0)
  await profile.locator('.fv-live-profile-follow').click()
  await expect(profile.locator('.fv-live-profile-follow')).toHaveText('Follow Back')
  await profile.locator('.fv-live-profile-follow').click()
  await expect(profile.locator('.fv-live-profile-follow')).toHaveText('Following')
  await profile.locator('.fv-profile-stats').getByRole('button',{name:/Followers/}).click()
  await expect(profile.getByText('This list is private.')).toBeVisible()
  await expect(profile.locator('.profile-connections')).toHaveCount(0)
})

test('gift badge collection lives in Settings, not on the profile',async({page})=>{
  await signInFixture(page,'/')
  await page.getByRole('navigation',{name:'Primary'}).getByRole('button',{name:'Profile',exact:true}).click()
  await expect(page.locator('.fv-gifter-profile-section')).toHaveCount(0)
  await expect(page.getByText('Gifts Sent')).toHaveCount(0)
  await page.getByRole('button',{name:'Settings',exact:true}).click()
  await page.getByRole('button',{name:/Gift badges/}).click()
  await expect(page.locator('.fv-gifter-tier-strip article')).toHaveCount(9)
})

test('owner can identify one-way follows, follow back, and keep connection lists out of the system Inbox',async({page})=>{
  await signInFixture(page,'/',null,'split')
  const nav=page.getByRole('navigation',{name:'Primary'})
  await nav.getByRole('button',{name:'Profile',exact:true}).click()
  await page.locator('.fv-profile-stats').getByRole('button',{name:/Followers/}).click()
  const filters=page.getByRole('group',{name:'Filter connections'})
  await filters.getByRole('button',{name:'Not following back',exact:true}).click()
  let region=page.getByRole('region',{name:'Not following back',exact:true})
  await expect(region.getByText('Outgoing Fixture',{exact:true})).toBeVisible()
  await expect(region.getByText('Profile Fixture',{exact:true})).toHaveCount(0)
  await filters.getByRole('button',{name:'To follow back',exact:true}).click()
  region=page.getByRole('region',{name:'To follow back',exact:true})
  await region.getByRole('button',{name:'Follow Back',exact:true}).click()
  await expect(region.getByText('No connections in this list')).toBeVisible()
  await filters.getByRole('button',{name:'Friends',exact:true}).click()
  await expect(page.locator('.profile-connection-row').getByRole('button',{name:'Friends',exact:true})).toBeVisible()
  await nav.getByRole('button',{name:'Inbox',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Inbox',exact:true})).toBeVisible()
  await expect(page.getByText('Profile Fixture',{exact:true})).toHaveCount(0)
  await expect(page.getByRole('button',{name:'Not following back',exact:true})).toHaveCount(0)
})

test('native Fameboard windows, categories, retry, spotlight and empty results',async({page})=>{
  const calls=[]
  let fail=true
  await signInFixture(page,'/?view=fameboard',async route=>{
    const args=route.request().postDataJSON();calls.push(args)
    if(fail){fail=false;return route.fulfill({status:403,json:{message:'unavailable'}})}
    const rows=args.p_kind==='creators'&&args.p_window==='7d'?[]:Array.from({length:4},(_,i)=>({rank_position:i+1,user_id:'test-'+i,display_name:'Test rank '+(i+1),username:null,avatar_url:null,score:2930-i,secondary:12-i}))
    await route.fulfill({json:rows})
  })
  const sheet=page.getByRole('dialog',{name:'Fameboard'})
  await expect(sheet).toBeVisible()
  await sheet.getByRole('button',{name:'Retry'}).click()
  await expect(sheet.getByText('FRONT OF THE WAVE · #1')).toBeVisible()
  await expect(sheet.getByText('THE BOARD')).toBeVisible()
  await expect(sheet.getByText('12 gifts')).toBeVisible()
  for(const period of ['Daily','Weekly']){
    await sheet.getByRole('button',{name:period,exact:true}).click()
    for(const category of ['Supporters','Pulse','Creators']){
      await sheet.getByRole('button',{name:category,exact:true}).click()
      await expect.poll(()=>calls.at(-1)).toMatchObject({p_kind:category.toLowerCase(),p_window:period==='Daily'?'24h':'7d',p_limit:100})
      await expect(sheet.locator('.fb-content')).toHaveAttribute('aria-busy','false')
    }
  }
  await expect(sheet.getByText('No Fameboard activity in this window yet.')).toBeVisible()
  await sheet.getByRole('button',{name:'Close Fameboard'}).click()
  await expect(sheet).toHaveCount(0)
  await expect(page.getByRole('heading',{name:'All creators'})).toBeVisible()
})

for(const period of ['Daily','Weekly'])test(period+' Fameboard re-reads exactly once at UTC rollover',async({page})=>{
  let count=0
  await page.clock.install({time:new Date('2026-12-05T23:59:00Z')})
  await signInFixture(page,'/?view=fameboard',route=>{count++;return route.fulfill({json:[]})})
  const dialog=page.getByRole('dialog',{name:'Fameboard'})
  await expect(dialog.getByText('No Fameboard activity in this window yet.')).toBeVisible()
  await page.clock.pauseAt(new Date('2026-12-05T23:59:55Z'))
  await page.evaluate(()=>globalThis.document.dispatchEvent(new Event('visibilitychange')))
  if(period==='Weekly')await dialog.getByRole('button',{name:'Weekly',exact:true}).click()
  await expect(dialog.getByRole('timer')).toContainText('00:00:05')
  await expect(dialog.getByText('No Fameboard activity in this window yet.')).toBeVisible()
  const before=count
  await page.clock.runFor(6000)
  await expect.poll(()=>count).toBe(before+1)
  await expect(dialog.getByRole('timer')).toContainText(period==='Daily'?'23:59:59':'6d 23:59:59')
  await page.clock.runFor(2000)
  expect(count).toBe(before+1)
})

test('owner-only one-dollar test requires confirmation and never lowers creator minimum',async({page})=>{
  await signInFixture(page)
  await page.route('**/account_roles?*',r=>r.fulfill({json:{role:'owner'}}))
  let phase='ready',requests=0,eligible=true
  await page.route('**/functions/v1/stripe-us-payout',r=>{
    const body=r.request().postDataJSON()
    if(body.action==='status')return r.fulfill({json:{enabled:true,bank_ready:true,bank_connected:true,withdrawable_cents:0}})
    if(body.action==='owner_test_status')return r.fulfill({json:eligible?{enabled:true,phase,amount_cents:100,bank_ready:true,funds_ready:true}:{enabled:false}})
    if(body.action==='owner_test_withdraw'){expect(body).toEqual({action:'owner_test_withdraw',amount_cents:100,confirm:true});requests++;phase='transferred';return r.fulfill({json:{status:'processing'}})}
    if(body.action==='owner_test_reconcile'){phase='bank_paid';return r.fulfill({json:{status:'paid'}})}
    return r.fulfill({status:403,json:{error:'Forbidden'}})
  })
  await page.getByRole('navigation',{name:'Primary'}).getByRole('button',{name:'Profile'}).click()
  await page.getByRole('button',{name:'Settings',exact:true}).click()
  await page.getByRole('button',{name:/Withdrawals/}).click()
  await expect(page.getByText('Minimum withdrawal: $25.00')).toBeVisible()
  await page.getByRole('button',{name:'Withdraw $1.00',exact:true}).click()
  expect(requests).toBe(0)
  await page.getByRole('button',{name:'Cancel',exact:true}).click()
  expect(requests).toBe(0)
  await page.getByRole('button',{name:'Withdraw $1.00',exact:true}).click()
  await page.getByRole('button',{name:'Confirm $1.00 withdrawal',exact:true}).click()
  await expect(page.getByText('Stripe transfer recorded. Waiting for bank settlement.')).toBeVisible()
  expect(requests).toBe(1)
  await expect(page.getByRole('button',{name:'Withdraw $1.00',exact:true})).toHaveCount(0)
  await page.getByRole('button',{name:'Check bank payout'}).click()
  await expect(page.getByText('Bank payout confirmed. Test complete.')).toBeVisible()
  eligible=false
  await page.getByRole('button',{name:'Refresh test status'}).click()
  await expect(page.getByRole('region',{name:'Owner payout test'})).toHaveCount(0)
})
