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
