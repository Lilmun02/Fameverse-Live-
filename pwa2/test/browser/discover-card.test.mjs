import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {createServer} from 'vite';
const {chromium}=createRequire(import.meta.url)('playwright');

test('Discover and Home use human viewer symbols without presenting taps as views',async(t)=>{
  const server=await createServer({configFile:fileURLToPath(new URL('../fixtures/vite.visual.config.mjs',import.meta.url)),logLevel:'error'});
  await server.listen();t.after(()=>server.close());
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
  t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,serviceWorkers:'block'});
  await context.route('https://**/*',route=>route.abort());
  const page=await context.newPage();
  for(const view of ['home','discover']){
    await page.goto(server.resolvedUrls.local[0].replace(/\/$/,'')+'/test/fixtures/live-layout.html?view='+view);
    const card=page.locator('.live-card').filter({hasText:'Outside stream'});
    await card.waitFor();
    assert.equal(await card.locator('.fv-room-viewers svg[data-symbol="human"]').count(),1);
    assert.equal(await card.getByLabel('Viewer count unavailable').innerText(),'—');
    assert.equal(await card.getByText('1000',{exact:true}).count(),0);
    const followed=page.locator('.live-card').filter({hasText:'Followed stream'});
    await followed.getByLabel('7 viewers').waitFor();
    assert.equal(await followed.getByLabel('7 viewers').innerText(),'7');
    await card.locator('.live-room-open').click();
    assert.equal(await page.evaluate(()=>window.fixtureWatch.at(-1).id),'outside-live');
  }
});
