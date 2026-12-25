import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {createServer} from 'vite';
const {chromium}=createRequire(import.meta.url)('playwright');
const mock=fileURLToPath(new URL('../fixtures/handover-app-auth.mjs',import.meta.url));

test('signed-in PWA shell traverses Home, Profile, Settings, Wallet, Store and Live without leaking account state',async t=>{
  const server=await createServer({configFile:false,root:fileURLToPath(new URL('../../',import.meta.url)),logLevel:'error',
    server:{host:'127.0.0.1',port:0},resolve:{alias:[{find:/^(?:\.\/|\.\.\/)auth\.js$/,replacement:mock}]}});
  await server.listen();t.after(()=>server.close());
  const origin=new URL(server.resolvedUrls.local[0]).origin;
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
  t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  const prohibited=[];
  await context.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin!==origin){prohibited.push(url.origin);return route.abort();}
    if(url.pathname==='/api/us-payout'){
      assert.equal(req.postDataJSON().action,'status');
      return route.fulfill({contentType:'application/json',body:JSON.stringify({enabled:false})});
    }
    if(url.pathname==='/api/stream-token'||url.pathname==='/api/live-gift'){prohibited.push(url.pathname);return route.abort();}
    return route.continue();
  });
  const page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const nav=label=>page.getByRole('navigation',{name:'Primary'}).getByRole('button',{name:label,exact:true});
  const text=label=>page.getByText(label,{exact:true});
  async function settings(){await nav('Profile').click();await page.getByRole('button',{name:'Settings',exact:true}).click();await page.getByRole('heading',{name:'Settings',exact:true}).waitFor();}
  async function backToSettings(){await page.getByRole('button',{name:'‹ Settings',exact:true}).click();}
  await page.goto(origin);
  await text('Fixture room').waitFor();
  await page.getByRole('button',{name:'Following',exact:true}).click();
  await text('Fixture room').waitFor();
  await settings();
  await page.getByRole('button',{name:/Wallet 55 coins/}).click();
  await page.getByTestId('wallet-total').getByText('55',{exact:true}).waitFor();
  assert.equal(await page.getByTestId('wallet-purchased').textContent(),'0');
  await page.getByRole('button',{name:'Coin Shop · Recharge'}).click();
  await page.getByTestId('coin-store-balance').getByText('55',{exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Buy',exact:true}).count(),1);
  await page.getByRole('button',{name:'Wallet',exact:true}).click();
  await page.getByTestId('wallet-total').getByText('55',{exact:true}).waitFor();
  await backToSettings();
  await page.getByRole('button',{name:/Notifications Optional system alerts/}).click();
  await page.getByRole('button',{name:'Sign up for system alerts'}).click();
  await text('Signed up').waitFor();
  await backToSettings();
  await page.getByRole('button',{name:/Notifications Optional system alerts/}).click();
  await text('Signed up').waitFor();
  await page.getByRole('button',{name:'Opt out of system alerts'}).click();
  await text('Not signed up').waitFor();
  assert.deepEqual(await page.evaluate(()=>window.handoverFixtureWrites),[['alerts','test-alpha',true],['alerts','test-alpha',false]]);
  await backToSettings();
  await page.getByRole('button',{name:'‹ Profile',exact:true}).click();
  await nav('Live').click();
  await page.getByRole('heading',{name:'Set up your live'}).waitFor();
  await page.getByRole('button',{name:'Go Live',exact:true}).click();
  await page.getByRole('button',{name:'Cancel',exact:true}).click();
  assert.equal(await page.getByRole('alertdialog').count(),0);
  await nav('Home').click();
  await text('Fixture room').waitFor();
  await settings();
  await page.getByRole('button',{name:/Account & security/}).click();
  await page.getByRole('button',{name:'Sign out',exact:true}).click();
  await page.getByRole('button',{name:'Confirm sign out'}).click();
  await page.getByRole('button',{name:'Sign in',exact:true}).waitFor();
  assert.equal(await page.getByRole('navigation',{name:'Primary'}).count(),0);
  await page.locator('input[name="email"]').fill('beta@example.invalid');
  await page.locator('input[name="password"]').fill('fixture-not-a-real-password');
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await text('Fixture room').waitFor();
  await settings();
  await page.getByRole('button',{name:/Wallet 22 coins/}).click();
  await page.getByTestId('wallet-total').getByText('22',{exact:true}).waitFor();
  assert.equal(await text('55').count(),0);
  await backToSettings();
  await page.getByRole('button',{name:'‹ Profile',exact:true}).click();
  await nav('Live').click();
  await text('Live hosting requires policy acceptance.').waitFor();
  assert.equal(await page.getByRole('button',{name:'Go Live',exact:true}).count(),0);
  assert.deepEqual(prohibited,[]);
  assert.deepEqual(errors,[]);
});
