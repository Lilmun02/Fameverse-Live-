import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {createServer} from 'vite';
const {chromium}=createRequire(import.meta.url)('playwright');
const fixture=name=>fileURLToPath(new URL('../fixtures/'+name,import.meta.url));
test('actual PWA broadcast ends, releases both devices and shows summary before Home',async t=>{
  const server=await createServer({configFile:false,root:fileURLToPath(new URL('../../',import.meta.url)),logLevel:'error',server:{host:'127.0.0.1',port:0},resolve:{alias:[
    {find:/^@stream-io\/video-react-sdk$/,replacement:fixture('live-end-mock.jsx')},
    {find:/^\.\/community-data\.mjs$/,replacement:fixture('live-end-mock.jsx')},
    {find:/^\.\/use-cohost\.jsx$/,replacement:fixture('cohost-mock.jsx')},
  ]}});
  await server.listen();t.after(()=>server.close());
  const origin=new URL(server.resolvedUrls.local[0]).origin;
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--no-sandbox']});
  t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,permissions:['camera','microphone'],serviceWorkers:'block'});
  await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  const page=await context.newPage();
  const keyErrors=[];
  page.on('console',entry=>{if(entry.type()==='error'&&entry.text().includes('same key'))keyErrors.push(entry.text());});
  await page.addInitScript(()=>{window.fixtureDisposals=0;});
  await page.goto(origin+'/test/fixtures/live-end.html');
  await page.getByRole('navigation',{name:'Primary'}).getByRole('button',{name:'Live',exact:true}).click();
  await page.getByRole('button',{name:'Go Live',exact:true}).click();
  await page.getByRole('button',{name:'Confirm Go Live'}).click();
  await page.getByRole('button',{name:'End live',exact:true}).waitFor();
  assert.deepEqual(await page.evaluate(()=>window.fixtureEndTracks.map(t=>[t.kind,t.readyState])),[['video','live'],['audio','live']]);
  assert.ok(await page.evaluate(()=>window.fixturePreviewAtBroadcast),'the same SDK camera must decode before broadcasting');
  await page.getByRole('button',{name:'End live',exact:true}).click();
  const dialog=page.getByRole('alertdialog',{name:'End live'});
  await dialog.getByRole('button',{name:'Cancel'}).click();
  assert.equal(await page.evaluate(()=>window.fixtureEndEvents.includes('stop-live')),false);
  await page.getByRole('button',{name:'End live',exact:true}).click();
  await dialog.getByRole('button',{name:'End Live',exact:true}).evaluate(button=>{button.click();button.click();});
  await page.waitForFunction(()=>window.fixtureDisposals>0);
  assert.equal(await page.evaluate(()=>window.fixtureDisposals),1,'cohost cleanup runs once before transport shutdown');
  assert.ok(await dialog.getByRole('button',{name:'Cancel'}).isDisabled());
  await page.evaluate(()=>window.fixtureResolveDisposal());
  await page.getByRole('heading',{name:'Session summary'}).waitFor();
  assert.equal(await page.getByText('Verified fixture session',{exact:true}).count(),1);
  assert.equal(await page.getByText('1m 3s',{exact:true}).count(),1);
  assert.equal(await page.getByText('Viewers at end',{exact:true}).count(),1);
  assert.equal(await page.getByText('Fixture Gifter',{exact:true}).count(),1);
  assert.deepEqual(await page.evaluate(()=>window.fixtureEndTracks.map(t=>t.readyState)),['ended','ended']);
  assert.deepEqual(await page.evaluate(()=>window.fixtureEndEvents),['room-start','video-off','audio-off','video-on','audio-on','join','broadcast','stop-live','video-off','audio-off','leave','disconnect','room-end']);
  assert.equal(await page.getByRole('navigation',{name:'Primary'}).count(),0);
  await page.getByRole('button',{name:'Done',exact:true}).click();
  await page.getByRole('navigation',{name:'Primary'}).getByRole('button',{name:'Home',exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Home',exact:true}).getAttribute('aria-current'),'page');
  assert.equal(await page.getByText('Set up your live').count(),0);
  assert.equal(await page.getByText('Nobody is live yet').count(),1);
  assert.deepEqual(keyErrors,[],'Home stories and Live feed keep separate identities on return');
  assert.equal(await page.evaluate(()=>window.fixtureEndEvents.filter(e=>e==='room-start'||e==='stop-live').length),2);
});
