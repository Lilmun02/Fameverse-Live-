import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createServer} from 'vite';
const {chromium}=createRequire(import.meta.url)('playwright');
const fixture='/test/fixtures/wallet-media.html';
const mock=fileURLToPath(new URL('../fixtures/wallet-auth-mock.js',import.meta.url));

test('Coin Shop layout and fullscreen Highlight play at phone widths',async t=>{
  const video=execFileSync('ffmpeg',['-loglevel','error','-f','lavfi','-i','color=c=purple:s=80x144:r=10','-t','2','-c:v','libvpx','-f','webm','pipe:1']);
  const server=await createServer({configFile:false,logLevel:'error',server:{host:'127.0.0.1',port:0},
    resolve:{alias:[{find:/^\.\.\/auth\.js$/,replacement:mock}]}});
  await server.listen();
  t.after(()=>server.close());
  const origin=new URL(server.resolvedUrls.local[0]).origin;
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
  t.after(()=>browser.close());
  for(const width of [320,390,412]){
    const context=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
    try{
      await context.route('**/*',route=>{
        const url=new URL(route.request().url());
        if(url.origin!==origin)return route.abort();
        return url.pathname==='/fixture-video.webm'?route.fulfill({body:video,contentType:'video/webm'}):route.continue();
      });
      await context.addInitScript(()=>{window.open=()=>({location:{set href(url){window.fixtureCheckout=url;}},close(){}});});
      const page=await context.newPage();
      await page.goto(origin+fixture+'?shop');
      await page.getByText('Fame Coins · $4.99',{exact:true}).waitFor();
      const [gem,copy,buy]=await Promise.all(['.fv-coin-gem','.fv-coin-pack-copy','.fv-coin-pack button'].map(s=>page.locator(s).boundingBox()));
      assert.ok(gem.x+gem.width<=copy.x&&copy.x+copy.width<=buy.x&&buy.x+buy.width<=width);
      const [back,title,refresh]=await Promise.all(['.fv-legal-bar button:first-child','.fv-legal-bar h2','.fv-legal-bar button:last-child'].map(s=>page.locator(s).boundingBox()));
      assert.equal(back.width,44);assert.equal(refresh.width,44);
      assert.ok(back.x+back.width<=title.x&&title.x+title.width<=refresh.x&&refresh.x+refresh.width<=width);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      await page.getByRole('button',{name:'Buy',exact:true}).click();
      await page.waitForFunction(()=>window.fixtureCheckout==='https://checkout.stripe.com/fixture');
      assert.deepEqual(await page.evaluate(()=>window.fixtureRequests),[{action:'config'},{action:'create',pack_id:'fixture-pack'}]);
      await page.getByRole('button',{name:'Back to Settings'}).click();
      assert.equal(await page.evaluate(()=>window.fixtureBack),true);
      await page.goto(origin+fixture);
      await page.locator('.fv-media-thumb').waitFor();
      await page.getByRole('button',{name:/Fixture highlight/}).click();
      const dialog=page.getByRole('dialog',{name:'Story'});
      assert.deepEqual(await dialog.boundingBox(),{x:0,y:0,width,height:844});
      await page.waitForFunction(()=>document.querySelector('[role=dialog] video')?.currentTime>0.1);
      assert.equal(await dialog.locator('video').evaluate(v=>v.videoHeight),144);
      await dialog.getByRole('button',{name:'Close story'}).click();
      await dialog.waitFor({state:'detached'});
    }finally{await context.close();}
  }
});

test('Settings contains both Coin Shop paths and denies withdrawal actions to an ineligible account',async t=>{
  const server=await createServer({configFile:false,logLevel:'error',server:{host:'127.0.0.1',port:0},
    resolve:{alias:[{find:/^\.\.\/auth\.js$/,replacement:mock}]}});
  await server.listen();
  t.after(()=>server.close());
  const origin=new URL(server.resolvedUrls.local[0]).origin;
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
  t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  const actions=[];
  let fundsReady=true,statusError=false;
  await context.route('**/*',route=>{
    const request=route.request();
    const url=new URL(request.url());
    if(url.origin!==origin)return route.abort();
    if(url.pathname!=='/api/us-payout')return route.continue();
    const actor=request.headers().authorization;
    const {action}=request.postDataJSON();
    actions.push(action);
    if(action==='owner_test_status')return route.fulfill({json:actor==='Bearer fixture-owner'?{enabled:true,phase:'ready',amount_cents:100,bank_ready:true,funds_ready:true}:{enabled:false}});
    if(statusError)return route.fulfill({status:503,json:{error:'Status unavailable'}});
    return route.fulfill({json:actor==='Bearer fixture-owner'?
      {enabled:true,bank_ready:true,funds_ready:fundsReady,withdrawable_cents:2700}:{enabled:false}});
  });
  const page=await context.newPage();
  const button=(name,exact=true)=>page.getByRole('button',{name,exact});
  const heading=name=>page.getByRole('heading',{name,exact:true});
  await page.goto(origin+fixture+'?settings');
  await page.locator('.fv-settings-identity').waitFor();
  assert.equal(await page.locator('button.fv-settings-identity,.pw-edit').count(),0);
  await page.locator('.pw-shop').click();
  await heading('Buy Fame Coins').waitFor();
  await button('Settings').click();
  await heading('Settings').waitFor();
  await page.locator('.pw-coins').click();
  await page.getByTestId('wallet-total').getByText('55').waitFor();
  await page.getByTestId('wallet-purchased').getByText('40').waitFor();
  await page.getByTestId('wallet-earnings').getByText('$27.00').waitFor();
  await button('Coin Shop · Recharge').click();
  await button('Wallet').click();
  await heading('Wallet').waitFor();
  await button('‹ Settings').click();
  await page.locator('.pw-help').click();
  assert.equal(await page.getByText('Support feedback').count(),0);
  await page.getByText('Camera or microphone issues').click();
  await button('Check permissions').click();
  await heading('Privacy').waitFor();
  await button('Refresh permissions').waitFor();
  await button('‹ Settings').click();
  await page.locator('.pw-earnings').click();
  assert.equal(await button('Withdraw $1.00 owner test').count(),0);
  await button('Withdrawals').click();
  await page.getByText('Withdrawals are not available for this account yet.').waitFor();
  assert.equal(await button('Withdraw $25.00').count(),0);
  assert.equal(await button('Connect bank account').count(),0);
  assert.equal(await button('Withdraw $1.00 owner test').count(),0);
  await page.goto(origin+fixture+'?settings&owner');
  await page.locator('.pw-earnings').click();
  await page.getByText('Reserved for existing withdrawals:').getByText('$25.00').waitFor();
  await button('Withdraw $1.00 owner test').click();
  await button('Confirm $1.00 owner payout').waitFor();
  await button('Cancel').click();
  assert.equal(await button('Confirm $1.00 owner payout').count(),0);
  await button('Withdrawals').click();
  await button('Withdraw $25.00').click();
  await button('Confirm withdrawal').waitFor();
  await button('Cancel').click();
  assert.equal(await button('Confirm withdrawal').count(),0);
  fundsReady=false;
  await button('Refresh').click();
  await page.getByText(/Stripe has not confirmed sufficient settled funds/).waitFor();
  assert.equal(await button('Withdraw $25.00').count(),0);
  fundsReady=true;
  await button('Refresh').click();
  await button('Withdraw $25.00').waitFor();
  statusError=true;
  await button('Refresh').click();
  await page.getByRole('alert').getByText('Status unavailable').waitFor();
  assert.equal(await button('Withdraw $25.00').count(),0);
  assert.ok(actions.length>=4&&actions.every(action=>['status','owner_test_status'].includes(action)));
});
