import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createServer} from 'vite';
const {chromium}=createRequire(import.meta.url)('playwright');
const fixture='/test/fixtures/gift-handover.html';
const stage='.fv-live-gift-playback';
const senderId='guest';
// Asset is owner-delivered and private. CI uses the synthetic mandatory test.
const handedOver=process.env.FAMEVERSE_GIFT_QA_WEBM;
async function harness(t,clip,scenario="viewer"){
  const server=await createServer({configFile:fileURLToPath(new URL('../fixtures/vite.visual.config.mjs',import.meta.url)),logLevel:'error'});
  await server.listen();t.after(()=>server.close());
  const origin=new URL(server.resolvedUrls.local[0]).origin;
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',
    args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required']});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,permissions:['camera'],serviceWorkers:'block'});
  page.setDefaultTimeout(16000);
  let release;const gate=new Promise(resolve=>{release=resolve;});
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin===origin)return route.continue();
    if(url.host==='fixture.invalid'&&['/first.webm','/second.webm','/orbit.webm'].includes(url.pathname)){
      if(url.pathname==='/first.webm')await gate;
      return route.fulfill({contentType:'video/webm',body:clip});
    }
    return route.abort();
  });
  await page.goto(origin+fixture+'?view='+scenario);
  return {page,release};
}
async function noWrites(page){
  assert.deepEqual(await page.evaluate(()=>window.fixtureGiftCalls),[]);
  assert.equal(await page.evaluate(()=>window.fixtureSent.filter(event=>event.event==='gift').length),0);
}
async function emit(page,id,giftId,quantity=1){
  await page.evaluate(payload=>window.fixtureEmitGift(payload),{id,giftId,quantity,senderId});
}
test('metadata alone is not a usable thumbnail; playback stays clear until decoded frame and duplicate receipt advances once',async t=>{
  const clip=execFileSync('ffmpeg',['-loglevel','error','-f','lavfi','-i','testsrc2=size=64x64:rate=12','-t','1','-c:v','libvpx','-f','webm','pipe:1']);
  const {page,release}=await harness(t,clip);
  const gift=page.getByRole('button',{name:/Amethyst Rose QA/});
  await page.getByRole('button',{name:'Gifts',exact:true}).click();
  await gift.waitFor();
  assert.ok(await gift.isDisabled());
  await gift.locator('video').evaluate(v=>v.dispatchEvent(new Event('loadedmetadata')));
  assert.ok(await gift.isDisabled(),'metadata event without a decoded frame cannot enable an unplayable gift');
  await page.getByRole('button',{name:'Close gifts'}).click();
  await emit(page,'first-receipt','gift-first',2);
  await emit(page,'first-receipt','gift-first',2);
  await emit(page,'second-receipt','gift-second');
  await page.locator(stage).waitFor();
  assert.match(await page.locator(stage).innerText(),/Fixture Guest sent Amethyst Rose QA ×2/);
  assert.equal(await page.locator(stage+' video').evaluate(v=>getComputedStyle(v).opacity),'0','unloaded video must not paint a rectangle');
  release();
  await page.waitForFunction(selector=>{const v=document.querySelector(selector+' video');return v?.currentTime>0&&getComputedStyle(v).opacity==='1';},stage);
  const placement=await page.locator(stage).evaluate(el=>{
    const video=el.querySelector('video').getBoundingClientRect(),sender=el.querySelector('.fv-gift-sender').getBoundingClientRect();
    return {below:sender.top>=video.bottom-1,clear:getComputedStyle(el).backgroundColor==='rgba(0, 0, 0, 0)',decoration:getComputedStyle(el.querySelector('.fv-gift-sender')).textDecorationLine};
  });
  assert.deepEqual(placement,{below:true,clear:true,decoration:'none'});
  await page.getByText('Fixture Guest sent Second animation QA',{exact:true}).waitFor();
  await page.locator(stage).waitFor({state:'detached'});
  await noWrites(page);
});
test('private handed-over VP9 alpha and embedded audio play through the gift shortcut and sequential receipts',{skip:!handedOver},async t=>{
  const clip=readFileSync(handedOver);
  assert.equal(createHash('sha256').update(clip).digest('hex'),'7cfe0b39714109773bf82424b9a2424d7498759532dd802c850a60a9219d0172');
  const meta=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','stream=codec_type,codec_name,width,height:stream_tags=alpha_mode:format=duration','-of','json',handedOver]));
  assert.deepEqual(meta.streams.map(s=>s.codec_type),['video','audio']);
  assert.equal(meta.streams[0].codec_name,'vp9');assert.equal(meta.streams[0].tags.alpha_mode,'1');
  assert.equal(meta.streams[0].width,1280);assert.equal(meta.streams[0].height,720);
  assert.equal(meta.streams[1].codec_name,'opus');assert.ok(Math.abs(Number(meta.format.duration)-5.008)<0.001);
  const {page,release}=await harness(t,clip);release();
  for(const shortcut of ['Gifts']){
    await page.getByRole('button',{name:shortcut,exact:true}).click();
    const gift=page.getByRole('dialog',{name:'Gifts'}).getByRole('button',{name:/Amethyst Rose QA/});
    await gift.click();
    assert.ok(await gift.locator('video').evaluate(v=>v.readyState>=2&&v.videoWidth===1280&&v.videoHeight===720));
    assert.ok(await page.locator('.fv-gift-send').isEnabled());
    await page.getByRole('button',{name:'Close gifts'}).click();
  }
  await page.locator('.fv-live-canvas').evaluate(el=>{el.style.background='#19b453';for(const v of el.querySelectorAll('video'))v.style.visibility='hidden';});
  await emit(page,'actual-first','gift-first');
  await emit(page,'actual-first','gift-first');
  await emit(page,'actual-second','gift-second');
  await page.waitForFunction(selector=>{const v=document.querySelector(selector+' video');return v?.currentTime>1&&getComputedStyle(v).opacity==='1';},stage);
  assert.match(await page.locator(stage).innerText(),/Fixture Guest sent Amethyst Rose QA/);
  const playback=page.locator(stage+' video');
  assert.equal(await playback.evaluate(v=>v.muted||v.loop),false);
  assert.equal(await page.locator(stage+' audio').count(),0,'embedded audio is the only media track');
  const decoded=await playback.evaluate(v=>({duration:v.duration,audioBytes:v.webkitAudioDecodedByteCount}));
  assert.ok(Math.abs(decoded.duration-5.008)<.1);
  if(typeof decoded.audioBytes==='number')assert.ok(decoded.audioBytes>0,'Chromium decoded the embedded audio stream');
  // Sample only inside the letterboxed movie content, not the outer video box.
  const bounds=await playback.boundingBox();
  const height=bounds.width*720/1280;
  const image=await page.screenshot({clip:{x:Math.round(bounds.x),y:Math.round(bounds.y+(bounds.height-height)/2),width:Math.floor(bounds.width),height:Math.floor(height)}});
  const samples=JSON.parse(execFileSync('python',['-c',`from PIL import Image
import sys,io,json
im=Image.open(io.BytesIO(sys.stdin.buffer.read())).convert("RGB")
pixels=list(im.get_flattened_data() if hasattr(im,'get_flattened_data') else im.getdata())
green=sum(abs(r-25)<6 and abs(g-180)<6 and abs(b-83)<6 for r,g,b in pixels)
print(json.dumps({"green":green,"total":len(pixels)}))`],{input:image}));
  assert.ok(samples.green>samples.total*.1&&samples.green<samples.total*.9,'decoded video must expose stage color through alpha and still show artwork');
  await page.getByText('Fixture Guest sent Second animation QA',{exact:true}).waitFor();
  await page.waitForFunction(selector=>document.querySelector(selector+' video')?.currentTime>0,stage);
  await page.locator(stage).waitFor({state:'detached'});
  await noWrites(page);
});

test('host presents new verified receipts in order and never repeats already observed receipt IDs',async t=>{
  const clip=execFileSync('ffmpeg',['-loglevel','error','-f','lavfi','-i','testsrc2=size=64x64:rate=12','-t','1','-c:v','libvpx','-f','webm','pipe:1']);
  const {page,release}=await harness(t,clip,'host');release();
  await page.waitForFunction(()=>window.fixtureReceiptReads>0);
  await page.getByRole('button',{name:'Gifts',exact:true}).click();
  await page.getByRole('button',{name:/Amethyst Rose QA/}).click();
  await page.getByRole('button',{name:'Close gifts'}).click();
  const rows=[
    {id:'host-second',sender_user_id:senderId,gift_id:'gift-second',quantity:1,coins_spent:10},
    {id:'host-first',sender_user_id:senderId,gift_id:'gift-first',quantity:2,coins_spent:10}
  ];
  await page.evaluate(rows=>{window.fixtureGiftReceipts=rows;},rows);
  await page.getByText('Fixture Guest sent Amethyst Rose QA ×2',{exact:true}).waitFor();
  await page.waitForFunction(selector=>document.querySelector(selector+' video')?.currentTime>0,stage);
  await page.getByText('Fixture Guest sent Second animation QA',{exact:true}).waitFor();
  await page.locator(stage).waitFor({state:'detached'});
  const readCount=await page.evaluate(()=>window.fixtureReceiptReads);
  await page.waitForFunction(count=>window.fixtureReceiptReads>count,readCount);
  await page.waitForTimeout(200);
  assert.equal(await page.locator(stage).count(),0);
  await noWrites(page);
});

test('advancing an interrupted receipt explicitly releases its media before the next gift',async t=>{
  const clip=execFileSync('ffmpeg',['-loglevel','error','-f','lavfi','-i','testsrc2=size=64x64:rate=12','-f','lavfi','-i','sine=frequency=440:sample_rate=48000','-t','3','-c:v','libvpx','-c:a','libopus','-f','webm','pipe:1']);
  const {page,release}=await harness(t,clip);release();
  await page.getByRole('button',{name:'Gifts',exact:true}).click();
  await page.getByRole('button',{name:/Amethyst Rose QA/}).waitFor();
  await page.getByRole('button',{name:'Close gifts'}).click();
  await emit(page,'interrupted-first','gift-first');await emit(page,'next-receipt','gift-second');
  await page.waitForFunction(selector=>{const v=document.querySelector(selector+' video');return v?.currentTime>0&&!v.paused;},stage);
  await page.locator(stage+' video').evaluate(v=>{window.fixtureRetiredGift=v;v.dispatchEvent(new Event('error'));});
  await page.getByText('Fixture Guest sent Second animation QA',{exact:true}).waitFor();
  await page.waitForFunction(selector=>document.querySelector(selector+' video')?.currentTime>0,stage);
  assert.deepEqual(await page.evaluate(()=>({paused:window.fixtureRetiredGift.paused,src:window.fixtureRetiredGift.getAttribute('src')})),{paused:true,src:null});
  await noWrites(page);
});
