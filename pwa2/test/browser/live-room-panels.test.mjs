import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {createServer} from 'vite';
const {chromium}=createRequire(import.meta.url)('playwright');
test('HTML Live header opens real room panels and existing Ranks without remounting the stream',async t=>{
  const configFile=fileURLToPath(new URL('../fixtures/vite.visual.config.mjs',import.meta.url));
  const server=await createServer({configFile,logLevel:'error'});
  await server.listen();t.after(()=>server.close());
  const origin=new URL(server.resolvedUrls.local[0]).origin;
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',
    args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,permissions:['camera'],serviceWorkers:'block'});
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(5000);
  const button=name=>page.getByRole('button',{name,exact:true});
  for(const [view,width] of [['host',320],['viewer',390],['cohost',412]]){
    await page.setViewportSize({width,height:width===320?568:844});
    await page.goto(origin+'/test/fixtures/live-layout.html?view='+view+'&supporters=1');
    await page.locator('.fv-live-header').waitFor();
    assert.equal(await button('Open Ranks').count(),1,'header must expose the approved Ranks action');
    assert.deepEqual(await page.evaluate(()=>window.fixtureRankCalls),[]);
    if(view==='host'){
      await button('Top supporters').click();
      await page.getByRole('dialog',{name:'Supporters'}).getByText('25 coins').waitFor();
      assert.equal(await page.locator('.fv-live-supporters > span').count(),3);
      assert.equal(await page.locator('.fv-room-panel li').count(),4);
      await button('Close panel').click();
    }else assert.equal(await button('Top supporters').count(),0,'no fabricated supporter bubbles');
    const header=await page.locator('.fv-live-header').evaluate(node=>Array.from(node.children).map(c=>c.getBoundingClientRect().toJSON()));
    assert.ok(header.every((rect,i)=>rect.width>0&&rect.right<=width&&(i===0||header[i-1].right<=rect.x)),'compact identity, avatars and controls fit');
    assert.equal((await page.locator('.fv-live-avatar').boundingBox()).width,width<=365?22:26);
    await button('Viewers').click();
    const stats=page.getByRole('dialog',{name:'Live activity'});
    await stats.getByText('42 viewers').waitFor();
    assert.equal(await stats.getByText('Fixture Guest',{exact:true}).count(),1);
    assert.equal(await stats.getByText(/Fixture Creator/).count(),0);
    await stats.getByRole('button',{name:'Taps'}).click();
    await stats.getByText('137 taps').waitFor();
    await button('Close panel').click();
    await button('FameTaps').click();
    await stats.getByText('137 taps').waitFor();
    await page.keyboard.press('Escape');
    await stats.waitFor({state:'detached'});
    await button('Open Ranks').click();
    const ranks=page.getByRole('dialog',{name:'Ranks'});
    await ranks.getByText('Fixture Leader').waitFor();
    await ranks.getByRole('button',{name:'Weekly'}).click();
    await ranks.getByRole('button',{name:'Pulse'}).click();
    await ranks.getByRole('button',{name:'Taps'}).click();
    assert.deepEqual(await page.evaluate(()=>window.fixtureRankCalls),[['creators','daily'],['creators','weekly'],['pulse','weekly'],['taps','weekly']]);
    await button('Close rankings').click();
    await button('Open creator profile').click();
    const mini=page.getByRole('dialog',{name:'Mini profile'});
    await mini.getByText('Fixture bio').waitFor();
    if(view==='viewer'){
      await mini.getByRole('button',{name:'Follow',exact:true}).click();
      await page.waitForFunction(()=>window.fixtureFollowCalls.length===1);
      assert.equal(await button('Following').count(),1,'confirmed mini-profile follow updates the header');
      assert.deepEqual(await page.evaluate(()=>window.fixtureFollowCalls.map(c=>c.following)),[true]);
    }
    await button('Gifts').click();
    await page.getByRole('dialog',{name:'Gifts'}).waitFor();
    assert.equal(await mini.count(),0,'the mini profile cannot cover gift selection');
    await button('Close gifts').click();
    assert.equal(await page.evaluate(()=>window.fixtureExited),0);
    assert.ok(await page.evaluate(()=>window.fixtureStream.getVideoTracks().every(t=>t.readyState==='live')));
    assert.equal(await page.getByRole('dialog').count(),0);
  }
  assert.deepEqual(errors,[]);
});
