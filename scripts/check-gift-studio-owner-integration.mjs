/* global document */
import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'
import { openRehearsal, unrelated } from '../tests/fixtures/gift-studio-live/rehearsal.mjs'

const rehearsal = await openRehearsal({duration:5})
const server = await createServer({server:{host:'127.0.0.1',port:0}})
let browser
try {
  await server.listen()
  browser = await chromium.launch(process.env.CHROMIUM_EXECUTABLE_PATH
    ? {executablePath:process.env.CHROMIUM_EXECUTABLE_PATH} : {channel:'chromium'})
  const page = await browser.newPage({viewport:{width:1280,height:920}})
  page.setDefaultTimeout(8000)
  let advertised = false
  let studioCalls = 0
  await page.route('https://**/*',route => route.abort())
  await page.route('**/api/owner/control',route => route.fulfill({json:{authorized:true,mode:'owner-access'}}))
  await page.route('**/api/owner/console',route => route.fulfill({json:{
    authorized:true, items:[], ...(advertised && {giftStudioCapability:'private-qa-v1'}),
  }}))
  await page.route('**/api/owner/gift-studio',async route => {
    studioCalls++
    const req = route.request()
    const res = await rehearsal.transport(new Request(req.url(),{
      method:req.method(),headers:req.headers(),body:req.postDataBuffer(),
    }))
    await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:Buffer.from(await res.arrayBuffer())})
  })
  await page.goto('http://127.0.0.1:'+server.httpServer.address().port+'/tests/fixtures/owner.html?section=gifts')
  const button = name => page.getByRole('button',{name,exact:true})
  const label = name => page.getByLabel(name,{exact:true})
  const visible = value => page.getByText(value,{exact:true}).waitFor()
  await button('Unlock secure access').click()
  await page.getByText('Gift prices and activation are read', {exact:false}).waitFor()
  assert.equal(await button('New gift').count(),0)
  assert.equal(studioCalls,0)
  advertised = true
  await button('Refresh').click()
  await button('New gift').click()
  await label('Gift name').fill('Winter Comet (QA fixture)')
  await label('Coin price').fill('1000')
  await label('Category').fill('Holiday')
  await label('Sort position').fill('3')
  await label('Available from (UTC)').fill('2027-01-01T12:00')
  await button('Save draft').click()
  await visible('Draft saved.')
  for (const [kind,name] of [['video','Animation'],['thumbnail','Thumbnail'],['audio','Separate audio']]) {
    await label(name).setInputFiles(await rehearsal.sample(kind))
    await visible('Uploaded privately. Save the draft to keep this media attached.')
  }
  await page.getByRole('combobox',{name:'Playback duration',exact:true}).selectOption('freeze')
  await label('Hold until (milliseconds)').fill('6000')
  await label('Enabled').check()
  await button('Save draft').click()
  await visible('Draft saved.')
  await button('Private preview').click()
  await page.getByRole('region',{name:'Private gift preview'}).waitFor()
  assert.match(await page.locator('.gift-studio video').getAttribute('src'),/^blob:/)
  assert.equal(await page.locator('.gift-studio audio').count(),0)
  await page.waitForFunction(() => Math.abs(document.querySelector('.gift-studio video').duration - 6) < 0.08)
  await button('Play preview').click()
  try {
    await page.waitForFunction(() => document.querySelector('.gift-studio video').currentTime > 0.1)
  } catch (error) {
    const state = await page.locator('.gift-studio video').evaluate(video => ({
      code:video.error?.code, message:video.error?.message, ready:video.readyState,
      supported:video.canPlayType('video/mp4; codecs="avc1.64000a, mp4a.40.2"'),
      previewNotice:video.closest('section').querySelector('[role="alert"]')?.textContent,
    }))
    throw new Error('Private media playback failed: '+JSON.stringify(state),{cause:error})
  }
  if (process.env.GIFT_STUDIO_SCREENSHOT) await page.screenshot({path:process.env.GIFT_STUDIO_SCREENSHOT,fullPage:true})
  await button('Close preview').click()
  await button('Review for publishing').click()
  await button('Cancel').click()
  await button('Review for publishing').click()
  await button('Confirm publish').click()
  await visible('Revision published to private QA.')
  await button('Revision history').click()
  await visible('Revision history loaded.')
  await page.getByRole('listitem').filter({hasText:'Revision 1'}).getByRole('button',{name:'Recover',exact:true}).click()
  await button('Recover revision').click()
  await visible('Previous revision recovered as a draft.')
  await button('Duplicate as disabled draft').click()
  await button('Save draft').click()
  await visible('Draft saved.')
  assert.equal(await label('Gift name').inputValue(),'Winter Comet (QA fixture) (copy)')
  await button('Archive').click()
  await button('Save draft').click()
  await visible('Draft saved.')
  await button('Restore as disabled').click()
  await button('Save draft').click()
  await visible('Draft saved.')
  assert.equal(await label('Enabled').isChecked(),false)
  rehearsal.setActor(unrelated)
  await button('Revision history').click()
  await button('Unlock secure access').waitFor()
  assert.equal(await button('New gift').count(),0)
  console.log('PASS: existing /owner/gifts, real isolated uploads and SQL, 5-to-6-second private hold, stage, history, duplication, archive, restore, revocation')
} finally {
  await browser?.close()
  await server.close()
  await rehearsal.close()
}
