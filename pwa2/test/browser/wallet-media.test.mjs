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
  await page.getByText('From Fixture supporter').waitFor();
  const reads=await page.evaluate(()=>window.fixtureGiftReads);
  await button('Refresh wallet').click();
  await page.waitForFunction(n=>window.fixtureGiftReads>n,reads,{timeout:2000});
  await page.getByText('From Fixture supporter').waitFor();
  await button('Money history').click();
  await page.getByText('Processing',{exact:true}).waitFor();
  await page.getByText('Recharge',{exact:true}).waitFor();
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
  await page.goto(origin+fixture+'?settings&string-balance');
  await page.locator('.pw-coins').getByText('55 coins',{exact:true}).waitFor({timeout:2000});
  await page.goto(origin+fixture+'?settings&wrong-balance');
  await page.locator('.pw-coins').getByText('Unavailable',{exact:true}).waitFor({timeout:2000});
  await page.goto(origin+fixture+'?settings&unsigned');
  await page.locator('.pw-coins').click();
  await button('Coin Shop · Recharge').click();
  await button('Review Fameverse policy').click();
  await button('Back to Coin Shop').click({timeout:2000});
  await heading('Buy Fame Coins').waitFor();
  await button('Wallet').click();
  await heading('Wallet').waitFor();
  await page.goto(origin+fixture+'?settings&owner');
  await page.locator('.pw-earnings').click();
  await page.getByText('Reserved for existing withdrawals:').getByText('$25.00').waitFor();
  await button('Withdraw $1.00 owner test').click();
  await button('Confirm $1.00 owner payout').waitFor();
  await button('Cancel').click();
  assert.equal(await button('Confirm $1.00 owner payout').count(),0);
  await button('Withdrawals').click();
  await button('Withdraw $1.00 owner test').click();
  await button('Confirm $1.00 owner payout').waitFor();
  await button('Cancel').click();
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
  await page.goto(origin+fixture+'?settings&unconfigured');
  await page.locator('.pw-earnings').click();
  await page.getByText(/The payout service has not enabled/).waitFor();
  assert.equal(await button('Withdraw $1.00 owner test').count(),0);
  assert.ok(actions.length>=4&&actions.every(action=>['status','owner_test_status'].includes(action)));
});

test('returning from Wallet reloads the Settings summary after refreshing the balance',async t=>{
  const server=await createServer({configFile:false,logLevel:'error',server:{host:'127.0.0.1',port:0},
    resolve:{alias:[{find:/^\.\.\/auth\.js$/,replacement:mock}]}});
  await server.listen();
  t.after(()=>server.close());
  const origin=new URL(server.resolvedUrls.local[0]).origin;
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
  t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin)return route.abort();
    return url.pathname==='/api/us-payout'?route.fulfill({json:{enabled:false}}):route.continue();
  });
  const page=await context.newPage();
  await page.goto(origin+fixture+'?settings');
  await page.locator('.pw-coins').getByText('55 coins',{exact:true}).waitFor();
  await page.locator('.pw-coins').click();
  await page.getByTestId('wallet-total').getByText('55',{exact:true}).waitFor();
  await page.evaluate(()=>window.fixtureCoinBalance=65);
  await page.getByRole('button',{name:'Refresh wallet',exact:true}).click();
  await page.getByTestId('wallet-total').getByText('65',{exact:true}).waitFor();
  await page.getByRole('button',{name:'‹ Settings',exact:true}).click();
  await page.locator('.pw-coins').getByText('65 coins',{exact:true}).waitFor({timeout:2000});
  await context.close();
});

test('verified Settings balances do not wait on unrelated account reads',async t=>{
  const server=await createServer({configFile:false,logLevel:'error',server:{host:'127.0.0.1',port:0},
    resolve:{alias:[{find:/^\.\.\/auth\.js$/,replacement:mock}]}});
  await server.listen();
  t.after(()=>server.close());
  const origin=new URL(server.resolvedUrls.local[0]).origin;
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
  t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  let release;
  const pending=new Promise(resolve=>release=resolve);
  await context.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin)return route.abort();
    if(url.pathname==='/api/us-payout'){
      assert.equal(route.request().postDataJSON().action,'status');
      await pending;
      return route.fulfill({json:{enabled:false}}).catch(()=>{});
    }
    return route.continue();
  });
  const page=await context.newPage();
  try{
    await page.goto(origin+fixture+'?settings');
    await page.locator('.pw-coins').getByText('55 coins',{exact:true}).waitFor({timeout:2000});
    await page.locator('.pw-earnings').getByText('$27.00',{exact:true}).waitFor({timeout:2000});
    release();
    await page.goto(origin+fixture+'?settings&pending-earnings');
    await page.locator('.pw-coins').getByText('55 coins',{exact:true}).waitFor({timeout:2000});
    assert.equal(await page.locator('.pw-earnings').getByText('Loading…',{exact:true}).count(),1);
  }finally{release();await context.close();}
});

test('verified Wallet funding and earnings display while exchange history is pending',async t=>{
  const server=await createServer({configFile:false,logLevel:'error',server:{host:'127.0.0.1',port:0},
    resolve:{alias:[{find:/^\.\.\/auth\.js$/,replacement:mock}]}});
  await server.listen();
  t.after(()=>server.close());
  const origin=new URL(server.resolvedUrls.local[0]).origin;
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
  t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin)return route.abort();
    return url.pathname==='/api/us-payout'?route.fulfill({json:{enabled:false}}):route.continue();
  });
  const page=await context.newPage();
  await page.goto(origin+fixture+'?settings&pending-wallet-exchange');
  await page.locator('.pw-coins').click();
  await page.getByTestId('wallet-total').getByText('55',{exact:true}).waitFor({timeout:2000});
  await page.getByTestId('wallet-earnings').getByText('$27.00',{exact:true}).waitFor({timeout:2000});
  await page.getByTestId('wallet-purchased').getByText('Unavailable',{exact:true}).waitFor();
  await page.evaluate(()=>window.fixtureResolveHistory());
  await page.getByTestId('wallet-purchased').getByText('40',{exact:true}).waitFor({timeout:2000});
  await context.close();
});

test('a stalled earnings read terminates independently and existing refresh recovers without losing coins',async t=>{
  const server=await createServer({configFile:false,logLevel:'error',server:{host:'127.0.0.1',port:0},resolve:{alias:[{find:/^\.\.\/auth\.js$/,replacement:mock}]}});
  await server.listen();t.after(()=>server.close());
  const origin=new URL(server.resolvedUrls.local[0]).origin;
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  await page.route('**/*',r=>new URL(r.request().url()).origin!==origin?r.abort():new URL(r.request().url()).pathname==='/api/us-payout'?r.fulfill({json:{enabled:false}}):r.continue());
  await page.clock.install();
  await page.goto(origin+fixture+'?settings&pending-earnings');
  await page.locator('.pw-coins').getByText('55 coins',{exact:true}).waitFor();
  await page.locator('.pw-earnings').getByText('Loading…',{exact:true}).waitFor();
  await page.clock.fastForward(16000);
  await page.locator('.pw-earnings').getByText('Unavailable',{exact:true}).waitFor({timeout:1500});
  assert.equal(await page.locator('.pw-coins').getByText('55 coins',{exact:true}).count(),1);
  await page.locator('.pw-earnings').click();
  await page.evaluate(()=>window.fixtureEarningsReady=true);
  await page.getByRole('button',{name:'Refresh balance'}).click();
  await page.getByRole('status').getByText('$27.00',{exact:true}).waitFor();
  await page.getByRole('button',{name:'‹ Settings'}).click();
  await page.locator('.pw-earnings').getByText('$27.00',{exact:true}).waitFor();
});

test('approved Settings search and sections return to their origin without duplicate legal navigation',async t=>{
  const server=await createServer({configFile:false,logLevel:'error',server:{host:'127.0.0.1',port:0},resolve:{alias:[{find:/^\.\.?\/auth\.js$/,replacement:mock}]}});
  await server.listen();t.after(()=>server.close());
  const origin=new URL(server.resolvedUrls.local[0]).origin;
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:320,height:568},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  await page.route('**/*',r=>new URL(r.request().url()).origin!==origin?r.abort():new URL(r.request().url()).pathname==='/api/us-payout'?r.fulfill({json:{enabled:false}}):r.continue());
  await page.goto(origin+fixture+'?settings');
  const search=page.getByRole('searchbox',{name:'Search settings'}),back=page.getByRole('button',{name:'‹ Settings',exact:true});
  for(const [term,key] of [['log out','account'],['gift history','coins'],['mic','privacy'],['payout','earnings']]){
    await search.fill(term);
    assert.equal(await page.locator('.native-settings-group button').count(),1);
    assert.equal(await page.locator('.pw-'+key).count(),1);
  }
  await search.fill('');
  assert.equal(await page.locator('.native-settings-group button').count(),8);
  await page.locator('.pw-account').click();
  await page.getByText('fixture@example.invalid',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Sign out',exact:true}).click();
  await page.getByRole('button',{name:'Cancel',exact:true}).click();
  assert.deepEqual(await page.evaluate(()=>window.fixtureSignOutCalls),[]);
  await back.click();
  for(let i=0;i<2;i++){
    await page.locator('.pw-legal').click();
    assert.equal(await page.locator('.pw-settings > .community-back').count(),0);
    assert.equal(await page.getByRole('heading',{name:'Safety & legal',exact:true}).count(),1);
    await page.getByText('Signed — thank you.',{exact:false}).waitFor();
    await page.getByRole('button',{name:/Privacy Notice/}).click();
    await page.getByRole('heading',{name:'Privacy Notice',exact:true}).waitFor();
    await page.getByRole('button',{name:'Back to Safety & legal'}).click();
    await page.getByRole('button',{name:'Back to Settings'}).click();
  }
  await page.locator('.pw-notifications').click();
  await page.getByRole('button',{name:'Sign up for system alerts'}).click();
  await page.getByRole('button',{name:'Opt out of system alerts'}).click();
  await page.getByRole('button',{name:'Sign up for system alerts'}).waitFor();
  assert.deepEqual(await page.evaluate(()=>window.fixtureAlertWrites),[true,false]);
  await back.click();
  await page.locator('.pw-notifications').click();
  await page.getByRole('button',{name:'Sign up for system alerts'}).waitFor();
  await back.click();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
});
