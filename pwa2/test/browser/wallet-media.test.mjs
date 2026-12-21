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
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      await page.getByRole('button',{name:'Buy',exact:true}).click();
      await page.waitForFunction(()=>window.fixtureCheckout==='https://checkout.stripe.com/fixture');
      assert.deepEqual(await page.evaluate(()=>window.fixtureRequests),[{action:'config'},{action:'create',pack_id:'fixture-pack'}]);
      await page.getByRole('button',{name:'Back to Settings'}).click();
      assert.equal(await page.evaluate(()=>window.fixtureBack),true);
      await page.goto(origin+fixture);
      await page.getByRole('button',{name:/Fixture highlight/}).click();
      const dialog=page.getByRole('dialog',{name:'Story'});
      assert.deepEqual(await dialog.boundingBox(),{x:0,y:0,width,height:844});
      await page.waitForFunction(()=>document.querySelector('video')?.currentTime>0.1);
      assert.equal(await page.locator('video').evaluate(v=>v.videoHeight),144);
      await dialog.getByRole('button',{name:'Close story'}).click();
      await dialog.waitFor({state:'detached'});
    }finally{await context.close();}
  }
});
