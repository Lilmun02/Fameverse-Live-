import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {createServer} from 'vite';
const {chromium}=createRequire(import.meta.url)('playwright');

test('Home Following filters both entry points and passes the same selected lane when joining',async(t)=>{
  const server=await createServer({configFile:fileURLToPath(new URL('../fixtures/vite.visual.config.mjs',import.meta.url)),logLevel:'error'});
  await server.listen();t.after(()=>server.close());
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
  t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,serviceWorkers:'block'});
  await context.route('https://**/*',route=>route.abort());
  const page=await context.newPage();
  await page.goto(server.resolvedUrls.local[0].replace(/\/$/,'')+'/test/fixtures/live-layout.html?view=home');
  await page.locator('.live-room-open').filter({hasText:'Outside stream'}).waitFor();
  await page.getByRole('button',{name:'Following',exact:true}).click();
  assert.equal(await page.getByText('Outside Creator',{exact:true}).count(),0);
  assert.equal(await page.getByText('Outside stream',{exact:true}).count(),0);
  await page.locator('.fv-home-bubble').filter({hasText:'Followed Creator'}).click();
  await page.locator('.live-room-open').filter({hasText:'Followed stream'}).click();
  assert.deepEqual(await page.evaluate(()=>window.fixtureWatch),[{id:'followed-live',lane:['followed-live']},{id:'followed-live',lane:['followed-live']}]);
});
