import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createServer} from 'vite';
const {chromium}=createRequire(import.meta.url)('playwright');

test('the gift shortcut use animations only; custom quantity, media and permissions survive keyboard changes',async t=>{
  const server=await createServer({configFile:fileURLToPath(new URL('../fixtures/vite.visual.config.mjs',import.meta.url)),logLevel:'error'});
  await server.listen();t.after(()=>server.close());
  const origin=new URL(server.resolvedUrls.local[0]).origin;
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',
    args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
  t.after(()=>browser.close());
  const clip=execFileSync('ffmpeg',['-loglevel','error','-f','lavfi','-i','testsrc2=size=64x64:rate=12','-t','1','-c:v','libvpx','-f','webm','pipe:1']);
  for(const [width,height,role,entry,ordinary] of [[320,568,'host','Gifts'],[390,844,'viewer','Gifts'],[412,915,'cohost','Gifts'],[390,844,'viewer','Gifts',true]]){
    const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,permissions:['camera'],serviceWorkers:'block'});
    page.setDefaultTimeout(6500);
    let releaseOrbit;const orbitGate=new Promise(resolve=>{releaseOrbit=resolve;});
    await page.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if(url.origin===origin)return route.continue();
      if(url.host==='fixture.invalid'&&url.pathname==='/orbit.webm'){await orbitGate;return route.fulfill({contentType:'video/webm',body:clip});}
      return route.abort();
    });
    await page.goto(origin+'/test/fixtures/live-layout.html?view='+role+(ordinary?'&ordinary=1':''));
    await page.getByRole('button',{name:entry,exact:true}).click();
    const tray=page.getByRole('dialog',{name:'Gifts'}),send=tray.locator('.fv-gift-send');
    await tray.getByText('Preview unavailable').waitFor();
    assert.doesNotMatch(await tray.innerText(),/QA preview|CEO gift test|test coins|CEO test accounts/i);
    assert.equal(await tray.locator('select').count(),role==='cohost'?1:0,'only multiple eligible recipients need a selector');
    const trayBox=await tray.boundingBox();
    assert.ok(trayBox.height>=height*.52&&trayBox.height<=height*.66,'restore the previous 65dvh tray proportion without overflow');
    assert.ok(await tray.getByRole('button',{name:/Broken/}).isDisabled());
    assert.equal(await tray.getByText('Rose',{exact:true}).count(),0);
    assert.equal(await send.count(),0);
    assert.ok(await tray.getByRole('button',{name:/Orbit/}).isDisabled(),'unverified media is not selectable');
    releaseOrbit();
    await tray.getByRole('button',{name:/Orbit/}).click();
    const quantity=tray.getByLabel('Gift quantity');
    const row=tray.locator('.fv-gift-action-row'),selected=tray.locator('.fv-selected-gift');
    await selected.getByText('Orbit',{exact:true}).waitFor({timeout:2000});
    const aligned=async()=>{
      const [a,b,c]=await Promise.all([selected.boundingBox(),quantity.boundingBox(),send.boundingBox()]);
      assert.ok(a&&b&&c&&a.x+a.width<=b.x+1&&b.x+b.width<=c.x+1,'selected gift, Custom amount and Send are in one fixed row');
      assert.ok(Math.max(a.y,b.y,c.y)<Math.min(a.y+a.height,b.y+b.height,c.y+c.height),'all three controls overlap the same horizontal band');
      assert.ok(await row.isVisible());
    };
    await aligned();
    assert.match(await send.innerText(),/^Send/);
    await quantity.fill('11'); // Total balance 55, only 50 promo.
    assert.equal(await send.isDisabled(),!ordinary);
    await quantity.fill('12');assert.ok(await send.isDisabled());
    await quantity.fill('0');assert.ok(await send.isDisabled());
    await quantity.fill('8');assert.ok(await send.isEnabled());
    await quantity.press('Enter');
    assert.equal(await quantity.inputValue(),'8');
    assert.equal(await page.evaluate(()=>window.fixtureGiftCalls.length),0);
    const style=await tray.locator('.fv-gift-grid button[aria-pressed=true]').evaluate(b=>{
      const css=getComputedStyle(b);
      return [css.backgroundColor,css.borderWidth,css.textDecorationLine];
    });
    assert.deepEqual(style,['rgba(0, 0, 0, 0)','0px','none']);
    await quantity.focus();
    // Calling the same shortcut must not reset an open tray's selection or amount.
    await page.getByRole('button',{name:'Gifts',exact:true}).evaluate(button=>button.click());
    assert.equal(await quantity.inputValue(),'8');
    assert.ok(await send.isEnabled());
    await page.evaluate(()=>{
      Object.defineProperty(window.visualViewport,'height',{configurable:true,value:300});
      window.visualViewport.dispatchEvent(new Event('resize'));
    });
    await page.waitForFunction(()=>document.querySelector('.fv-live-gift-sheet').getBoundingClientRect().bottom<=301);
    for(const control of [quantity,send,tray.getByLabel('Close gifts')]){
      const box=await control.boundingBox();
      assert.ok(box.y>=0&&box.y+box.height<=301&&box.x>=0&&box.x+box.width<=width+1,'keyboard must not cover controls');
    }
    await aligned();
    if(role==='viewer')await page.evaluate(()=>{
      const play=HTMLMediaElement.prototype.play;
      let first=true;
      HTMLMediaElement.prototype.play=function(){
        if(first&&this.closest('.fv-live-gift-playback')){
          first=false;this.autoplay=false;this.pause();
          return Promise.reject(new DOMException('Gesture required','NotAllowedError'));
        }
        return play.call(this);
      };
    });
    if(role==='viewer')await page.clock.install();
    await send.click();
    await tray.waitFor({state:'detached'});
    if(role==='viewer'){
      const resume=page.getByRole('button',{name:'Play gift with sound'});
      await resume.waitFor();
      await page.clock.fastForward(16000);
      assert.ok(await resume.isVisible(),'a blocked animation must not expire before the recipient enables audio');
      await resume.click();
      await resume.waitFor({state:'detached'});
      assert.equal(await page.locator('.fv-live-gift-playback video').evaluate(v=>v.muted),false);
    }
    await page.waitForFunction(()=>document.querySelector('.fv-live-gift-playback video')?.currentTime>0);
    const calls=await page.evaluate(()=>window.fixtureGiftCalls);
    assert.equal(calls.length,1);assert.equal(calls[0].p_gift_id,'fixture-orbit');assert.equal(calls[0].p_quantity,8);
    assert.equal(await page.evaluate(()=>window.fixtureSent.filter(e=>e.event==='gift').length),1);
    await page.locator('.fv-live-gift-playback').waitFor({state:'detached'});
    await page.getByRole('button',{name:'Gifts',exact:true}).click();
    await tray.getByRole('button',{name:/Orbit/}).click();
    assert.equal(await quantity.inputValue(),'1');
    assert.equal(await page.evaluate(()=>window.fixtureGiftCalls.length),1);
    await page.goto(origin+'/test/fixtures/live-layout.html?view='+role+'&animatedRose=1');
    await page.getByRole('button',{name:'Gifts',exact:true}).click();
    await tray.getByRole('button',{name:/Orbit/}).waitFor();
    assert.equal(await tray.getByRole('button',{name:'Rose',exact:true}).count(),0);
    assert.equal(await send.count(),0,'the retired fake Rose must not auto-select a gift');
    if(role==='host'){
      await page.goto(origin+'/test/fixtures/live-layout.html?view=host&ordinaryHost=1');
      await page.getByRole('button',{name:entry,exact:true}).click();
      await tray.getByRole('button',{name:/Orbit/}).click();
      assert.equal(await send.count(),0,'ordinary solo host can browse but cannot send');
      assert.deepEqual(await page.evaluate(()=>window.fixtureGiftCalls),[]);
    }
    await page.close();
  }
});
