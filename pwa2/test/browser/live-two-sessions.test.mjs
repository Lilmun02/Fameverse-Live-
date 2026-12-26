import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {createServer} from 'vite';
const {chromium}=createRequire(import.meta.url)('playwright');
const configFile=fileURLToPath(new URL('../fixtures/vite.visual.config.mjs',import.meta.url));

// Two isolated browser sessions share an in-memory authority only. No provider,
// credentials, real accounts, gifts, or remote writes are involved.
test('host and viewer exchange comments and verified FameTaps; end cancels buffered viewer activity',async t=>{
  const server=await createServer({configFile,logLevel:'error'});await server.listen();t.after(()=>server.close());
  const origin=server.resolvedUrls.local[0].replace(/\/$/,'');
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',
    args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
  t.after(()=>browser.close());
  const pages=[];
  for(let n=0;n<2;n++){
    const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,permissions:['camera'],serviceWorkers:'block'});
    await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
    pages.push(await context.newPage());
  }
  const [host,viewer]=pages;
  let total=137,ended=false;
  const batches=[],followed=new Set(),seen=new Set();
  for(const [page,other] of [[host,viewer],[viewer,host]]){
    await page.exposeFunction('fixtureRelayComment',async payload=>{
      // Redeliver the same packet to model a duplicate broadcast.
      await other.evaluate(payload=>{window.fixtureEmitComment(payload);window.fixtureEmitComment(payload);},payload);
    });
    await page.exposeFunction('fixtureReadTaps',()=>total);
    await page.exposeFunction('fixtureWriteTaps',(roomId,batch)=>{
      batches.push(batch);assert.equal(roomId,'fixture-room');assert.equal(ended,false,'no tap write after end');
      assert.equal(page,viewer);
      if(!seen.has(batch.id)){seen.add(batch.id);total+=batch.times.length;}
      return {total,classification:'eligible'};
    });
  }
  await viewer.exposeFunction('fixtureReadFollow',id=>followed.has(id));
  await viewer.exposeFunction('fixtureWriteFollow',(id,next)=>{if(next)followed.add(id);else followed.delete(id);});
  await Promise.all([host.goto(origin+'/test/fixtures/live-layout.html?view=host'),viewer.goto(origin+'/test/fixtures/live-layout.html?view=viewer')]);
  for(const page of pages)await page.locator('.fv-live-header').waitFor();
  for(const [page,other,value] of [[viewer,host,'Viewer to host'],[host,viewer,'Host to viewer']]){
    await page.getByLabel('Comment',{exact:true}).fill(value);
    await page.getByRole('button',{name:'Send comment'}).click();
    await other.getByRole('log',{name:'Live comments'}).getByText(value,{exact:false}).waitFor();
    assert.equal(await other.getByRole('log').getByText(value,{exact:false}).count(),1);
  }
  await viewer.getByLabel('Open creator profile').click();
  await viewer.getByRole('dialog',{name:'Mini profile'}).getByRole('button',{name:'Follow',exact:true}).click();
  await viewer.locator('.fv-live-header').getByRole('button',{name:'Following',exact:true}).waitFor();
  assert.equal(followed.size,1);
  await viewer.getByRole('dialog',{name:'Mini profile'}).getByRole('button',{name:'Close'}).click();
  await viewer.getByRole('button',{name:'Send a heart'}).click({position:{x:180,y:250}});
  await viewer.waitForFunction(()=>document.querySelector('.fv-live-taps')?.innerText.includes('138'));
  await host.waitForFunction(()=>document.querySelector('.fv-live-taps')?.innerText.includes('138'));
  assert.equal(batches.length,1);assert.equal(batches[0].times.length,1);
  await viewer.evaluate(()=>{
    document.querySelector('.fv-live-tap-stage').click();
    window.dispatchEvent(new Event('fixture-live-ended'));
  });
  ended=true;
  await viewer.waitForFunction(()=>window.fixtureExited===1);
  await viewer.waitForTimeout(1500);assert.equal(batches.length,1);assert.equal(total,138);
  for(const page of pages)assert.deepEqual(await page.evaluate(()=>window.fixtureGiftCalls),[]);
});
