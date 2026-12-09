import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {createServer} from 'vite';
const {chromium}=createRequire(import.meta.url)('playwright');

test('own and public profiles show the two approved social counts in order',async(t)=>{
  const server=await createServer({configFile:fileURLToPath(new URL('../fixtures/vite.visual.config.mjs',import.meta.url)),logLevel:'error'});
  await server.listen();t.after(()=>server.close());
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
  t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,serviceWorkers:'block'});
  await context.route('https://**/*',route=>route.abort());
  const page=await context.newPage();
  for(const view of ['profile-own','profile-public']){
    await page.goto(server.resolvedUrls.local[0].replace(/\/$/,'')+'/test/fixtures/live-layout.html?view='+view);
    await page.locator('.native-stats').waitFor();
    assert.deepEqual(await page.locator('.native-stats small').allTextContents(),['Following','Followers']);
    assert.deepEqual(await page.locator('.native-stats strong').allTextContents(),['7','12']);
    const streak=page.locator('.fv-profile-streak');
    await streak.getByText('12',{exact:true}).waitFor();
    assert.deepEqual(await streak.locator('small').allTextContents(),['Streak','Best']);
    assert.deepEqual(await streak.locator('strong').allTextContents(),['5','12']);
    assert.doesNotMatch(await streak.innerText(),/days/i);
    assert.equal(await page.getByText('Friends',{exact:true}).count(),0);
    assert.equal(await page.getByText('User ID',{exact:true}).count(),0);
    assert.ok(await page.locator('.native-stats').evaluate(el=>el.scrollWidth<=el.clientWidth));
    if(view==='profile-own'){
      for(const [label,name] of [['Following','Following fixture'],['Followers','Follower fixture']]){
        await page.getByRole('button',{name:'Open '+label}).click();
        const dialog=page.getByRole('dialog',{name:label});
        await dialog.getByText(name,{exact:true}).waitFor();
        await dialog.getByRole('button',{name:'Close connections'}).click();
        assert.equal(await dialog.count(),0);
      }
    }else{
      assert.equal(await page.getByRole('button',{name:'Open Following'}).count(),0);
      assert.equal(await page.getByRole('button',{name:'Open Followers'}).count(),0);
    }
  }
});
