import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {createServer} from 'vite';

const require=createRequire(import.meta.url);
const {chromium}=require('playwright');
const configFile=fileURLToPath(new URL('../fixtures/vite.visual.config.mjs',import.meta.url));
const fixturePath='/test/fixtures/live-layout.html?view=viewer';

test('creator header and comment mini-profiles retain original card geometry at 320, 390 and 412px',async t=>{
  const server=await createServer({configFile,logLevel:'error'});await server.listen();t.after(()=>server.close());
  const origin=server.resolvedUrls.local[0].replace(/\/$/,'');
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
  t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width:320,height:568},isMobile:true,hasTouch:true,permissions:['camera'],serviceWorkers:'block'});
  await context.route('https://**/*',route=>route.abort());
  const page=await context.newPage();
  for(const [width,height] of [[320,568],[390,844],[412,915]]){
    await page.setViewportSize({width,height});
    await page.goto(origin+fixturePath);
    await page.getByLabel('Open creator profile').click();
    const card=page.getByRole('dialog',{name:'Mini profile'});
    await card.getByText('Fixture bio').waitFor();
    const assertGeometry=async(keyboard=0)=>{
      const panel=await card.boundingBox(),stage=await page.locator('.fv-live-canvas').boundingBox();
      const composer=await page.locator('.fv-live-chat form').boundingBox();
      const avatar=await card.locator('.fv-mini-profile-identity img,.fv-mini-avatar').boundingBox();
      assert.equal(panel.width,Math.min(300,width-76));
      assert.ok(panel.height>=100&&panel.height<=Math.min(144,height*.24)+1);
      assert.equal(panel.x,stage.x+10);
      assert.ok(Math.abs(stage.y+stage.height-panel.y-panel.height-58-keyboard)<1,'original card origin from the pre-compaction CTO source');
      assert.ok(composer.y-panel.y-panel.height>=3,'card clears the whole composer hit area');
      assert.equal(avatar.width,44);assert.equal(avatar.height,44);
      assert.equal(await card.getByText(/Followers|Following|Friends|Gifts Sent|@fixtureguest/).count(),0);
    };
    if(width===320){
      await card.locator('img').evaluate(img=>{img.src='data:image/png;base64,AA=='});
      assert.equal(await card.locator('.fv-mini-avatar').innerText({timeout:3000}),'F');
    }
    await assertGeometry();
    await card.getByRole('button',{name:'Close',exact:true}).click();
    await page.evaluate(()=>window.fixtureEmitComment({id:'mini-entry',userId:'guest',text:'Profile entry'}));
    await page.getByRole('button',{name:'Open Fixture Guest profile'}).click();
    await card.getByText('Fixture bio').waitFor();
    await assertGeometry();
    // Preserve the same origin (plus the existing keyboard offset) when the
    // visual viewport shrinks; the card must not overlap the real 44px composer.
    await page.getByLabel('Comment',{exact:true}).focus();
    await page.evaluate(()=>{
      Object.defineProperty(window.visualViewport,'height',{configurable:true,value:300});
      Object.defineProperty(window.visualViewport,'offsetTop',{configurable:true,value:0});
      window.visualViewport.dispatchEvent(new Event('resize'));
    });
    const keyboard=height-300;
    await page.waitForFunction(k=>document.querySelector('.fv-live-canvas').style.getPropertyValue('--fv-live-keyboard-offset')===k+'px',keyboard);
    await assertGeometry(keyboard);
    await page.evaluate(()=>{
      delete window.visualViewport.height;delete window.visualViewport.offsetTop;
      window.visualViewport.dispatchEvent(new Event('resize'));
    });
    await page.waitForFunction(()=>document.querySelector('.fv-live-canvas').style.getPropertyValue('--fv-live-keyboard-offset')==='0px');
    await card.getByRole('button',{name:'Close',exact:true}).click();
  }
});

test('following the broadcaster through either mini-profile entry point and header shares live state',async t=>{
  const server=await createServer({configFile,logLevel:'error'});await server.listen();t.after(()=>server.close());
  const origin=server.resolvedUrls.local[0].replace(/\/$/,'');
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
  t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,permissions:['camera'],serviceWorkers:'block'});
  await context.route('https://**/*',route=>route.abort());
  const page=await context.newPage();await page.goto(origin+fixturePath);
  const header=page.locator('.fv-live-header'),card=page.getByRole('dialog',{name:'Mini profile'});
  await header.getByRole('button',{name:'Follow',exact:true}).waitFor();
  await header.getByLabel('Open creator profile').click();
  await page.evaluate(()=>{window.fixturePauseFollow=true;});
  await card.getByRole('button',{name:'Follow',exact:true}).click();
  await page.waitForFunction(()=>typeof window.fixtureReleaseFollow==='function');
  assert.ok(await header.getByRole('button',{name:'Follow',exact:true}).isDisabled(),'header shares pending write lock');
  assert.ok(await card.getByRole('button',{name:'Follow',exact:true}).isDisabled(),'mini-profile shares pending write lock');
  await page.evaluate(()=>{window.fixturePauseFollow=false;window.fixtureReleaseFollow();});
  await header.getByRole('button',{name:'Following',exact:true}).waitFor({timeout:2500});
  assert.ok(await card.getByRole('button',{name:'Follow',exact:true}).isDisabled());
  assert.equal(await page.evaluate(()=>window.fixtureFollowCalls.length),1);
  // Existing header may unfollow, but mini-profile remains follow-only.
  await header.getByRole('button',{name:'Following',exact:true}).click();
  await header.getByRole('button',{name:'Follow',exact:true}).waitFor();
  assert.ok(await card.getByRole('button',{name:'Follow',exact:true}).isEnabled());
  await card.getByRole('button',{name:'Close',exact:true}).click();
  await page.evaluate(()=>window.fixtureEmitComment({id:'host-comment',userId:'7380401f-ee3a-4d06-a2e9-5248c56c9d6c',text:'Host comment entry'}));
  await page.getByRole('button',{name:/Open Fixture Creator.* profile/}).click();
  await card.getByRole('button',{name:'Follow',exact:true}).click();
  await header.getByRole('button',{name:'Following',exact:true}).waitFor();
  assert.ok(await card.getByRole('button',{name:'Follow',exact:true}).isDisabled());
  assert.deepEqual(await page.evaluate(()=>window.fixtureFollowCalls.map(call=>call.following)),[true,false,true]);
  // A different comment author's mini-profile never changes the host header.
  await card.getByRole('button',{name:'Close',exact:true}).click();
  await page.evaluate(()=>window.fixtureEmitComment({id:'guest-comment',userId:'guest',text:'Guest comment entry'}));
  await page.getByRole('button',{name:'Open Fixture Guest profile'}).click();
  await card.getByRole('button',{name:'Follow',exact:true}).click();
  await card.getByRole('button',{name:'Close',exact:true}).click();
  assert.ok(await header.getByRole('button',{name:'Following',exact:true}).isEnabled());
  assert.equal(await page.evaluate(()=>window.fixtureFollowCalls.at(-1).id),'guest');
  // A verified mini-profile follow also works before the header's initial read
  // finishes. Its delayed negative answer cannot overwrite the successful write.
  await page.goto(origin+fixturePath+'&lateRelation=1');
  await page.waitForFunction(()=>typeof window.fixtureReleaseRelation==='function');
  await header.getByLabel('Open creator profile').click();
  await card.getByRole('button',{name:'Follow',exact:true}).click();
  await header.getByRole('button',{name:'Following',exact:true}).waitFor();
  await page.evaluate(()=>window.fixtureReleaseRelation());
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  assert.ok(await header.getByRole('button',{name:'Following',exact:true}).isEnabled());
  assert.equal(await page.evaluate(()=>window.fixtureFollowCalls.length),1);
  // A failed mutation must not discard the still-pending honest initial read.
  await page.goto(origin+fixturePath+'&lateRelation=1');
  await page.waitForFunction(()=>typeof window.fixtureReleaseRelation==='function');
  await header.getByLabel('Open creator profile').click();
  await page.evaluate(()=>{window.fixtureFailFollow=true;});
  await card.getByRole('button',{name:'Follow',exact:true}).click();
  await card.getByRole('alert').waitFor();
  assert.equal(await card.getByRole('alert').innerText(),'Follow could not be updated.');
  await page.evaluate(()=>{window.fixtureFailFollow=false;window.fixtureReleaseRelation();});
  await header.getByRole('button',{name:'Follow',exact:true}).waitFor();
  assert.ok(await header.getByRole('button',{name:'Follow',exact:true}).isEnabled());
  assert.ok(await card.getByRole('button',{name:'Follow',exact:true}).isEnabled());
});
