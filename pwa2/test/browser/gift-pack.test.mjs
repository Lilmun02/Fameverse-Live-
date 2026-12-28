import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {createServer} from 'vite';
import {giftPack} from '../../src/gift-pack.mjs';
const {chromium}=createRequire(import.meta.url)('playwright');
async function harness(t){
  const server=await createServer({configFile:fileURLToPath(new URL('../fixtures/vite.visual.config.mjs',import.meta.url)),logLevel:'error'});
  await server.listen();t.after(()=>server.close());
  const origin=new URL(server.resolvedUrls.local[0]).origin;
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
  t.after(()=>browser.close());return {browser,origin};
}
test('eight unregistered approved gifts appear in the ordinary tray without preview or transaction',async t=>{
  const {browser,origin}=await harness(t);
  for(const [width,height,role] of [[320,568,'host'],[390,844,'viewer'],[412,915,'cohost']]){
    const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,permissions:['camera'],serviceWorkers:'block'});
    await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
    await page.goto(origin+'/test/fixtures/live-layout.html?view='+role);
    assert.equal(await page.getByRole('button',{name:'Rose',exact:true}).count(),0);
    for(let i=0;i<3;i++){
      await page.getByRole('button',{name:'Gifts',exact:true}).click();
      const tray=page.getByRole('dialog',{name:'Gifts'});
      assert.equal(await tray.getByRole('button',{name:'New gifts'}).count(),0);
      assert.equal(await tray.locator('[data-approved-pack]').count(),8);
      for(const gift of giftPack){
        const tile=tray.locator('[data-approved-pack="'+gift.id+'"]');
        assert.match(await tile.innerText(),new RegExp(gift.cost+' coins'));
        assert.ok(await tile.locator('img').evaluate(img=>img.complete&&img.naturalWidth>0));
      }
      const tile=tray.locator('[data-approved-pack="amethyst_rose"]');
      await tile.click();
      assert.ok(await tray.locator('.fv-gift-send').isDisabled());
      assert.match(await tray.innerText(),/Awaiting registration/);
      assert.equal(await page.locator('.fv-pack-preview').count(),0);
      await tray.getByRole('button',{name:'Close gifts'}).click();
      await tray.waitFor({state:'detached'});
      assert.deepEqual(await page.evaluate(()=>window.fixtureGiftCalls),[]);
    }
    await page.close();
  }
});

test('eight synthetic registered receipts use the approved transparent playback with one audio stream and queue order',async t=>{
  const {browser,origin}=await harness(t);
  for(const packed of [false,true]){
    const page=await browser.newPage({viewport:{width:packed?320:390,height:packed?568:844},isMobile:true,hasTouch:true,permissions:['camera'],serviceWorkers:'block'});
    if(packed)await page.addInitScript(()=>{
      const canPlay=HTMLMediaElement.prototype.canPlayType;
      HTMLMediaElement.prototype.canPlayType=function(type){return type.includes('video/webm')?'':canPlay.call(this,type);};
    });
    page.setDefaultTimeout(7000);
    await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
    await page.goto(origin+'/test/fixtures/gift-handover.html?view=viewer&registeredPack=1');
    await page.getByRole('button',{name:'Gifts',exact:true}).click();
    const tray=page.getByRole('dialog',{name:'Gifts'});
    await tray.locator('[data-approved-pack="royal_phoenix"]').waitFor();
    await tray.getByRole('button',{name:'Close gifts'}).click();
    for(let i=0;i<giftPack.length;i++){
      await page.evaluate(i=>{
        const payload={id:'verified-test-receipt-'+i,giftId:'fixture-registered-'+i,quantity:2,senderId:'guest'};
        window.fixtureEmitGift(payload);window.fixtureEmitGift(payload);
      },i);
    }
    for(const gift of giftPack){
      const playback=page.locator('.fv-live-gift-playback');
      await playback.getByText('Fixture Guest sent '+gift.label+' ×2',{exact:true}).waitFor();
      await page.waitForFunction(()=>{const v=document.querySelector('.fv-live-gift-playback video');return v?.currentTime>1&&!v.paused;});
      assert.equal(await playback.locator('video').count(),1);
      assert.ok(await playback.locator('video').evaluate((v,packed)=>!v.muted&&v.src.endsWith(packed?'.mp4':'.webm'),packed));
      const alpha=await playback.locator('canvas').evaluate(c=>{
        const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
        return pixels[3]<10&&pixels.some((n,i)=>i%4===3&&n>200);
      });
      assert.ok(alpha,'transparent artwork for '+gift.label);
      const canvas=await playback.locator('canvas').boundingBox(),sender=await playback.locator('.fv-gift-sender').boundingBox();
      assert.ok(sender.y>=canvas.y+canvas.height-1,'sender identification remains below the animation');
      await playback.locator('video').evaluate(v=>v.dispatchEvent(new Event('ended')));
    }
    await page.locator('.fv-live-gift-playback').waitFor({state:'detached'});
    assert.deepEqual(await page.evaluate(()=>window.fixtureGiftCalls),[]);
    await page.close();
  }
});

import {legacySources} from '../../src/gift-pack.mjs';
test('four original gift receipts have a clear perimeter, visible subject and single unmuted track',async t=>{
  const {browser,origin}=await harness(t);
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  page.setDefaultTimeout(7000);
  await page.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  await page.goto(origin+'/test/fixtures/gift-handover.html?view=viewer&legacyPack=1');
  await page.getByRole('button',{name:'Gifts',exact:true}).click();
  await page.getByText('ember-dragon',{exact:true}).waitFor();
  await page.getByLabel('Close gifts').click();
  for(const id of Object.keys(legacySources)){
    await page.evaluate(id=>{
      const receipt={id:'receipt-'+id,giftId:id,senderId:'guest',quantity:1};
      window.fixtureEmitGift(receipt);window.fixtureEmitGift(receipt);
    },id);
    const player=page.locator('.fv-live-gift-playback');
    await player.getByText('Fixture Guest sent '+id,{exact:true}).waitFor();
    await page.waitForFunction(()=>document.querySelector('.fv-live-gift-playback video')?.currentTime>1);
    assert.ok(await player.locator('video').evaluate(v=>!v.paused&&!v.muted));
    assert.ok(await player.locator('canvas').evaluate(c=>{
      const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
      return c.height>c.width&&data[3]<10&&data.at(-1)<10&&data.some((n,i)=>i%4===3&&n>175);
    }),id);
    await player.locator('video').evaluate(v=>v.dispatchEvent(new Event('ended')));
    await player.waitFor({state:'detached'});
  }
  assert.deepEqual(await page.evaluate(()=>window.fixtureGiftCalls),[]);
});
