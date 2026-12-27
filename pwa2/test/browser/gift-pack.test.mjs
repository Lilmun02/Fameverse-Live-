import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {createServer} from 'vite';
const {chromium}=createRequire(import.meta.url)('playwright');

test('all eight local previews play transparently without a gift transaction',async t=>{
  const server=await createServer({configFile:fileURLToPath(new URL('../fixtures/vite.visual.config.mjs',import.meta.url)),logLevel:'error'});
  await server.listen();t.after(()=>server.close());
  const origin=new URL(server.resolvedUrls.local[0]).origin;
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',
    args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
  t.after(()=>browser.close());
  for(const packed of [false,true]){
  const page=await browser.newPage({viewport:{width:packed?320:390,height:packed?568:844},isMobile:true,hasTouch:true,permissions:['camera']});
  if(packed)await page.addInitScript(()=>{
    const canPlay=HTMLMediaElement.prototype.canPlayType;
    HTMLMediaElement.prototype.canPlayType=function(type){return type.includes('video/webm')?'':canPlay.call(this,type);};
  });
  page.setDefaultTimeout(7000);
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await page.goto(origin+'/test/fixtures/live-layout.html?view=host');
  await page.getByRole('button',{name:packed?'Rose':'Gifts',exact:true}).click();
  await page.getByRole('button',{name:'New gifts'}).click();
  const items=page.locator('.fv-gift-grid button');
  assert.equal(await items.count(),8);
  for(let i=0;i<8;i++){
    await items.nth(i).click();
    const player=page.locator('.fv-pack-preview');
    await page.waitForFunction(()=>{
      const v=document.querySelector('.fv-pack-preview video');
      return v&&!v.paused&&v.currentTime>1.1;
    });
    assert.equal(await player.locator('video').evaluate(v=>v.muted),false);
    assert.equal(await player.locator('video').count(),1);
    if(packed)assert.ok(await player.locator('video').evaluate(v=>v.src.endsWith('.mp4')));
    const result=await player.locator('canvas').evaluate(c=>{
      const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
      return pixels[3]<10&&pixels.some((n,i)=>i%4===3&&n>200);
    });
    assert.ok(result,'transparent outer pixel and visible subject');
    await player.getByText('Close preview').click();
    await page.getByText('Preview only · No coins spent').waitFor();
  }
  assert.deepEqual(await page.evaluate(()=>window.fixtureGiftCalls),[]);
  assert.equal(await page.locator('.fv-gift-send').count(),0);
  await page.close();
  }
});

test('a stalled transparent WebM switches to its approved packed-alpha fallback without a send',async t=>{
  const server=await createServer({configFile:fileURLToPath(new URL('../fixtures/vite.visual.config.mjs',import.meta.url)),logLevel:'error'});
  await server.listen();t.after(()=>server.close());
  const origin=new URL(server.resolvedUrls.local[0]).origin;
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',
    args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,permissions:['camera']});
  page.setDefaultTimeout(7000);
  let unblock;
  const hold=new Promise(resolve=>{unblock=resolve;});t.after(()=>unblock());
  await page.route('**/*',async r=>{
    const url=new URL(r.request().url());
    if(url.origin!==origin)return r.abort();
    if(url.pathname==='/gifts/amethyst_rose.webm'){await hold;return r.abort().catch(()=>{});}
    return r.continue();
  });
  await page.goto(origin+'/test/fixtures/live-layout.html?view=host');
  await page.getByRole('button',{name:'Rose',exact:true}).click();
  await page.getByRole('button',{name:'New gifts'}).click();
  await page.clock.install();
  await page.getByRole('button',{name:/Amethyst Rose/}).click();
  const player=page.getByRole('dialog',{name:'Amethyst Rose preview'});
  await player.waitFor();
  await page.clock.fastForward(16000);
  await page.waitForFunction(()=>document.querySelector('.fv-pack-preview video')?.src.endsWith('/amethyst_rose.mp4'),null,{timeout:2500});
  await page.waitForFunction(()=>{const v=document.querySelector('.fv-pack-preview video');return v?.currentTime>1&&!v.paused;});
  const alpha=await player.locator('canvas').evaluate(c=>{
    const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    return pixels[3]<10&&pixels.some((n,i)=>i%4===3&&n>200);
  });
  assert.ok(alpha);
  assert.equal(await player.locator('video').count(),1);
  assert.equal(await player.locator('video').evaluate(v=>v.muted),false);
  await player.getByText('Close preview').click();
  assert.deepEqual(await page.evaluate(()=>window.fixtureGiftCalls),[]);
});
