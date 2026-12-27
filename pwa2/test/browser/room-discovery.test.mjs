import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {createServer} from 'vite';
const {chromium}=createRequire(import.meta.url)('playwright');
const fixture=name=>fileURLToPath(new URL('../fixtures/'+name,import.meta.url));
test('Live discovery stays usable when social data is unavailable',async t=>{
  const server=await createServer({configFile:false,root:fileURLToPath(new URL('../../',import.meta.url)),logLevel:'error',server:{host:'127.0.0.1',port:0},resolve:{alias:[
    {find:/^@stream-io\/video-react-sdk$/,replacement:fixture('live-end-mock.jsx')},
    {find:/^\.\/community-data\.mjs$/,replacement:fixture('live-end-mock.jsx')},
    {find:/^\.\/use-cohost\.jsx$/,replacement:fixture('cohost-mock.jsx')},
  ]}});
  await server.listen();t.after(()=>server.close());
  const origin=new URL(server.resolvedUrls.local[0]).origin;
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--no-sandbox']});
  t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,permissions:[],serviceWorkers:'block'});
  await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  const page=await context.newPage();
  page.setDefaultTimeout(5000);
  await page.goto(origin+'/test/fixtures/live-end.html');
  await page.getByText('Nobody is live yet').waitFor();
  await page.evaluate(()=>{

    const room={id:'active',title:'Open session',host:{id:'guest',name:'Guest'}};
    window.fixtureRooms=[room,room,{id:'own',title:'My session',host:{id:'fixture',name:'Self'}}];
  });
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await page.getByText('Open session').waitFor();
  assert.equal(await page.getByRole('button',{name:'Join live'}).count(),1);
  await page.evaluate(()=>{window.fixtureSocialOffline=true;});
  await page.getByRole('navigation').getByRole('button',{name:'Discover'}).click();
  await page.getByText('Could not load this section.',{exact:false}).waitFor();
  await page.getByRole('button',{name:'Live',exact:true}).first().click();
  await page.getByText('Open session').waitFor();
  assert.equal(await page.locator('.live-room-open').count(),1);
  await page.evaluate(()=>{window.fixtureRooms=[];document.dispatchEvent(new Event('visibilitychange'));});
  await page.getByText('No matching live rooms').waitFor();
  assert.equal(await page.locator('.live-room-open').count(),0);
  assert.deepEqual(await page.evaluate(()=>window.fixtureEndEvents),[]);
});
