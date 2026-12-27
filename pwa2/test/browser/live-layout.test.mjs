import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {createServer} from 'vite';
import {execFileSync} from 'node:child_process';

const require=createRequire(import.meta.url);
const {chromium}=require('playwright');
const output=process.env.LIVE_EVIDENCE_DIR||'/tmp/fameverse-live-evidence';
const fixtureConfig=fileURLToPath(new URL('../fixtures/vite.visual.config.mjs',import.meta.url));
const fixturePath='/test/fixtures/live-layout.html';

test('isolated mobile Live components preserve responsive header, stage and callbacks',async(t)=>{
  await mkdir(output,{recursive:true});
  const server=await createServer({configFile:fixtureConfig,logLevel:'error'});
  await server.listen();
  t.after(()=>server.close());
  const origin=server.resolvedUrls.local[0].replace(/\/$/,'');
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:[
    '--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost',
  ]});
  t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,permissions:['camera'],serviceWorkers:'block'});
  await context.route('https://**/*',route=>route.abort());
  // Decode a local test clip. No remote catalog, camera or wallet service.
  const clip=execFileSync('ffmpeg',['-loglevel','error','-f','lavfi','-i','testsrc2=size=64x64:rate=12','-t','1','-c:v','libvpx','-f','webm','pipe:1']);
  await context.route('https://fixture.invalid/orbit.webm',route=>route.fulfill({contentType:'video/webm',body:clip}));
  const page=await context.newPage();
  const open=async view=>{await page.goto(`${origin}${fixturePath}?view=${view}`);await page.locator(view==='setup'?'.fv-live-setup':'.fv-live-header').waitFor();};
  await open('viewer&ordinary=1');
  await page.getByRole('button',{name:'Rose',exact:true}).click();
  await page.getByText('Gift sending is available to CEO test accounts only.').waitFor();
  assert.equal(await page.getByRole('dialog',{name:'Gifts'}).getByText('Rose',{exact:true}).count(),0);
  assert.equal(await page.locator('.fv-gift-send').count(),0);
  assert.deepEqual(await page.evaluate(()=>window.fixtureGiftCalls),[]);
  await open('setup');
  assert.equal(await page.getByRole('button',{name:'Preview camera'}).count(),0);
  assert.equal(await page.locator('video').count(),0);
  await page.getByRole('button',{name:'Go Live',exact:true}).click();
  await page.getByRole('alertdialog',{name:'Start live broadcast'}).waitFor();
  await page.getByRole('button',{name:'Cancel'}).click();
  await page.screenshot({path:output+'/setup.png',fullPage:true});
  assert.equal(await page.getByLabel(/Live title/).inputValue(),'A fixture live title');
  for(const width of [320,390,412]){
    await page.setViewportSize({width,height:width===320?568:width===390?844:915});
    for(const view of ['host','viewer','cohost']){
      await open(view);
      await page.getByText('137',{exact:false}).first().waitFor();
      const layout=await page.evaluate(()=>{
        const rect=selector=>document.querySelector(selector).getBoundingClientRect().toJSON();
        const name=document.querySelector('.fv-live-identity strong');
        const identity=document.querySelector('.fv-live-identity'),heart=document.querySelector('.fv-live-hearts');
        return {identity:rect('.fv-live-identity'),count:rect('.fv-live-count'),taps:rect('.fv-live-taps'),exit:rect('.fv-live-exit'),
          canvas:rect('.fv-live-canvas'),nameWidth:name.clientWidth,nameScroll:name.scrollWidth,
          name:rect('.fv-live-identity strong'),heart:rect('.fv-live-hearts'),heartInside:identity.contains(heart),
          scrollWidth:document.documentElement.scrollWidth,innerWidth:window.innerWidth};
      });
      assert.ok(layout.nameScroll>layout.nameWidth,'long names truncate');
      assert.ok(layout.identity.right<=layout.count.left&&layout.count.right<=layout.taps.left&&layout.taps.right<=layout.exit.left,'top controls do not overlap');
      assert.ok(layout.heartInside&&layout.heart.y>=layout.name.bottom&&layout.heart.bottom<=layout.identity.bottom,'heart is below the name inside the bubble');
      assert.equal(await page.locator('.fv-live-count svg[aria-hidden="true"]').count(),1,'viewer count includes an icon');
      assert.equal(layout.exit.right<=width,true,'exit stays on screen');
      assert.equal(layout.canvas.width,width,'stage fills the viewport');
      assert.equal(layout.scrollWidth<=layout.innerWidth,true,'no horizontal overflow');
      assert.equal(await page.getByLabel('Viewers').innerText(),'42');
      assert.match(await page.getByLabel('Hearts').innerText(),/137/);
      assert.match(await page.getByLabel('FameTaps').innerText(),/137/);
      const draft=page.getByLabel('Comment',{exact:true});
      const submit=page.getByRole('button',{name:'Send comment'});
      assert.equal(await submit.count(),0,'no spare send control for an empty comment');
      const field=await draft.boundingBox();
      assert.ok(Math.abs(field.width-(width-153))<1&&field.x===10,'HTML editor composer width and anchor');
      const quick=await page.locator('.fv-host-toolbar button').evaluateAll(nodes=>nodes.map(el=>el.getBoundingClientRect().toJSON()));
      assert.equal(quick.length,3);
      for(const [i,r] of quick.entries()){
        assert.equal(r.width,44);assert.equal(r.height,44);
        assert.equal(width-r.left-r.width/2,[115,71,27][i],'HTML editor quick-action centers');
        assert.equal(r.top,field.y);
      }
      await draft.fill('   ');
      assert.equal(await submit.count(),0);
      await draft.fill('Test');
      assert.ok(await submit.isEnabled());
      const inline=await submit.boundingBox();
      assert.ok(inline.x>=field.x+90&&inline.x+inline.width<=quick[0].x,'send stays in the composer');
      await draft.fill('');
      await draft.blur();
      assert.equal(await page.getByLabel('Comment',{exact:true}).getAttribute('enterkeyhint'),'send');
      if(view!=='cohost'){
        const video=page.locator('.fv-live-canvas video').first();
        await video.waitFor({state:'visible'});
        await page.waitForFunction(()=>{const v=document.querySelector('.fv-live-canvas video');return v?.readyState>=2&&v.videoWidth>0&&getComputedStyle(v).visibility==='visible';});
        const geometry=await video.evaluate(v=>({rect:v.getBoundingClientRect().toJSON(),fit:getComputedStyle(v).objectFit,stage:v.closest('.fv-live-canvas').getBoundingClientRect().toJSON()}));
        for(const edge of ['x','y','width','height'])assert.ok(Math.abs(geometry.rect[edge]-geometry.stage[edge])<1,'solo video '+edge+' must match stage');
        assert.equal(geometry.fit,'cover','solo portrait media cannot letterbox');
      }
      if(view==='cohost'){
        const boxes=await page.locator('.fv-cohost-square').all();
        assert.equal(boxes.length,2);
        const [a,b]=await Promise.all(boxes.map(box=>box.boundingBox()));
        assert.ok(Math.abs(a.width-a.height)<1&&Math.abs(b.width-b.height)<1&&Math.abs(a.width-b.width)<1,'equal square co-host boxes');
        assert.ok(b.x-(a.x+a.width)<=2.1,'co-host squares remain side by side');
        assert.equal(await page.locator('.fv-cohost-coins').count(),1);
      }
      if(width===390){
        await page.screenshot({path:output+'/'+view+'.png'});
        await page.getByLabel('Open creator profile').click();
        const headerMini=page.getByRole('dialog',{name:'Mini profile'});
        await headerMini.getByText(/Fixture Creator/).waitFor();
        await headerMini.getByText('Fixture bio').waitFor();
        assert.equal(await headerMini.getByLabel('Verified badge').count(),1);
        assert.equal(await headerMini.getByText(/Followers|Following|Friends|Gifts Sent|@fixtureguest/).count(),0);
        assert.equal(await headerMini.getByRole('button',{name:'Follow',exact:true}).count(),view==='host'?0:1);
        assert.equal(await headerMini.getByLabel('Gifter level 0').innerText(),'Lv. 0');
        assert.equal(await headerMini.getByLabel('Verse Pioneer badge').innerText(),'Verse Pioneer');
        const card=await headerMini.boundingBox();
        assert.ok(card.width===300&&card.width>card.height&&card.height>=100&&card.height<=144,'original horizontal header mini-profile proportions');
        const avatar=await headerMini.locator('.fv-mini-profile-identity img,.fv-mini-avatar').boundingBox();
        assert.ok(avatar.width===44&&avatar.height===44,'original profile portrait dimensions');
        await page.getByRole('button',{name:'Close',exact:true}).click();
        if(view==='host'){
          await page.getByRole('button',{name:'Rose',exact:true}).click();
          await page.getByText(/CEO gift test · promotional coins only/).waitFor();
          assert.equal(await page.locator('.fv-gift-send').count(),0,'no silent substitute for a static Rose');
          await page.getByRole('button',{name:/Orbit/}).click();
          await page.getByLabel('Gift quantity').fill('8');
          await page.getByRole('button',{name:'Test Orbit · 40 coins'}).click();
          await page.getByRole('dialog',{name:'Gifts'}).waitFor({state:'detached'});
          assert.deepEqual(await page.evaluate(()=>window.fixtureGiftCalls),[{p_room_id:'fixture-room',p_gift_id:'fixture-orbit',p_quantity:8,p_recipient_user_id:'7380401f-ee3a-4d06-a2e9-5248c56c9d6c'}]);
          assert.equal(await page.evaluate(()=>window.fixtureSent.some(e=>e.event==='gift'&&e.payload.qaHostPreview===true)),true);
          await page.getByLabel('Live controls').click();
          assert.equal(await page.getByRole('button',{name:'Flip camera'}).count(),1);
          await page.screenshot({path:output+'/f-menu.png'});
          await page.getByLabel('End live').click();
          assert.equal(await page.getByRole('alertdialog',{name:'End live'}).count(),1);
          assert.equal(await page.evaluate(()=>window.fixtureExited),0);
          await page.getByRole('button',{name:'Cancel'}).click();
        }
        if(view==='viewer'){
          await page.getByRole('button',{name:'Rose',exact:true}).click();
          await page.getByRole('button',{name:/Orbit/}).click();
          const send=page.getByRole('button',{name:'Send Orbit · 5 coins'});
          await send.click();
          assert.deepEqual(await page.evaluate(()=>window.fixtureGiftCalls),[{p_room_id:'fixture-room',p_gift_id:'fixture-orbit',p_quantity:1}]);
          await page.getByRole('dialog',{name:'Gifts'}).waitFor({state:'detached'});
          await page.waitForFunction(()=>document.querySelector('.fv-live-gift-playback video')?.currentTime>0);
          await page.locator('.fv-live-gift-playback').waitFor({state:'detached'});
          await page.getByRole('button',{name:'Send a heart'}).click({position:{x:180,y:250}});
          const effect=page.locator('.fv-tap-effect');
          await effect.waitFor();
          assert.equal(await effect.locator('[data-tap-symbol="heart"]').innerText(),'♥');
          assert.equal(await effect.locator('[data-tap-symbol="F"]').innerText(),'F');
          await effect.waitFor({state:'detached'});
          assert.equal(await page.getByRole('button',{name:'Follow',exact:true}).count(),1);
          await page.getByRole('button',{name:'Follow',exact:true}).click();
          await page.getByRole('button',{name:'Following',exact:true}).waitFor();
          await page.getByLabel('Leave live').click();
          assert.equal(await page.evaluate(()=>window.fixtureExited),1);
        }
      }
    }
  }
  await page.setViewportSize({width:390,height:844});
  for(const view of ['host','viewer','cohost']){
    await open(view);
    await page.getByLabel('Comment',{exact:true}).focus();
    const stageBefore=await page.locator('.fv-live-canvas').boundingBox();
    await page.evaluate(()=>{
      Object.defineProperty(window.visualViewport,'height',{configurable:true,value:500});
      Object.defineProperty(window.visualViewport,'offsetTop',{configurable:true,value:0});
      window.visualViewport.dispatchEvent(new Event('resize'));
    });
    await page.waitForFunction(()=>document.querySelector('.fv-live-canvas').style.getPropertyValue('--fv-live-keyboard-offset')==='344px');
    assert.deepEqual(await page.locator('.fv-live-canvas').boundingBox(),stageBefore,'keyboard occlusion never resizes the stage');
    const comment=await page.getByLabel('Comment',{exact:true}).boundingBox();
    assert.ok(comment.y+comment.height<=500,'comment input is above the simulated keyboard');
    const keyboardMenu=await page.getByLabel('Live controls').boundingBox();
    assert.ok(keyboardMenu.y+keyboardMenu.height<=500,'F menu is above the simulated keyboard');
    if(view==='viewer')await page.screenshot({path:output+'/simulated-keyboard-occlusion.png'});
    // Blurring the input does not instantly dismiss a mobile keyboard.
    // The controls must not jump under it while the visual viewport is still covered.
    await page.getByLabel('Comment',{exact:true}).blur();
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    assert.equal(await page.locator('.fv-live-canvas').evaluate(el=>el.style.getPropertyValue('--fv-live-keyboard-offset')),'344px','blur must keep the controls above the still-open keyboard');
    const blurredMenu=await page.getByLabel('Live controls').boundingBox();
    assert.ok(blurredMenu.y+blurredMenu.height<=500,'blurred F menu stays accessible');
    await page.evaluate(()=>{
      delete window.visualViewport.height;delete window.visualViewport.offsetTop;
      window.visualViewport.dispatchEvent(new Event('resize'));
    });
    await page.waitForFunction(()=>document.querySelector('.fv-live-canvas').style.getPropertyValue('--fv-live-keyboard-offset')==='0px');
  }
  await page.setViewportSize({width:390,height:500});
  await open('viewer');
  await page.getByLabel('Comment',{exact:true}).focus();
  const input=await page.getByLabel('Comment',{exact:true}).boundingBox();
  const menu=await page.getByLabel('Live controls').boundingBox();
  assert.ok(input.y+input.height<=500&&menu.y+menu.height<=500,'controls fit resized viewport');
  await page.getByLabel('Comment',{exact:true}).fill('Hello from a fixture');
  await page.screenshot({path:output+'/focused-comment-resized.png'});
  await page.getByRole('button',{name:'Send comment'}).click();
  await page.waitForFunction(()=>window.fixtureSent.some(event=>event.event==='comment'));
  assert.equal(await page.getByLabel('Comment',{exact:true}).inputValue(),'');
  assert.equal(await page.evaluate(()=>window.fixtureSent.filter(event=>event.event==='comment').length),1);
  await page.getByLabel('Comment',{exact:true}).fill('Second comment');
  await page.getByLabel('Comment',{exact:true}).press('Enter');
  await page.waitForFunction(()=>window.fixtureSent.filter(event=>event.event==='comment').length===2);
  assert.equal(await page.getByRole('button',{name:'Send comment'}).count(),0);
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>window.fixtureEmitComment({id:'fixture-guest-comment',userId:'guest',text:'A fixture comment'}));
  await page.getByRole('button',{name:'Open Fixture Guest profile'}).click();
  const mini=page.getByRole('dialog',{name:'Mini profile'});
  await mini.getByLabel('Gifter level 3').waitFor();
  const panel=await mini.boundingBox(),stage=await page.locator('.fv-live-canvas').boundingBox(),composer=await page.locator('.fv-live-chat form').boundingBox();
  assert.ok(panel.width===300&&panel.width>panel.height&&panel.height>=100&&panel.height<=144,'original horizontal mini-profile proportions');
  assert.ok(panel.x===stage.x+10&&Math.abs(stage.y+stage.height-(panel.y+panel.height)-58)<1,'left anchor and safe clearance above the composer');
  assert.ok(panel.y>=stage.y+stage.height*.6&&panel.y+panel.height<=composer.y-3,'mini-profile stays beside the chat near the bottom');
  await page.screenshot({path:output+'/mini-profile.png'});
  await mini.getByRole('button',{name:'Follow',exact:true}).click();
  await page.waitForFunction(()=>Array.from(document.querySelectorAll('[aria-label="Mini profile"] button')).some(button=>button.textContent==='Follow'&&button.disabled));
  assert.deepEqual(await page.evaluate(()=>window.fixtureFollowCalls.at(-1)),{id:'guest',following:true});
  assert.equal(await mini.getByRole('button',{name:'Following',exact:true}).count(),0);
  assert.ok(await mini.getByRole('button',{name:'Follow',exact:true}).isDisabled(),'mini-profile never unfollows');
  assert.equal(await page.evaluate(()=>window.fixtureFollowCalls.filter(call=>call.id==='guest').length),1);
  await mini.getByRole('button',{name:'Close'}).click();
  await page.evaluate(()=>{for(let i=0;i<30;i++)window.fixtureEmitComment({id:`history-${i}`,userId:'guest',text:`History comment ${i} with text to read`});});
  await page.waitForFunction(()=>document.querySelectorAll('.fv-live-messages p').length>=32);
  const history=page.getByRole('log',{name:'Live comments'});
  assert.ok(await history.evaluate(el=>el.scrollHeight>el.clientHeight),'comment history is scrollable');
  await history.evaluate(el=>{el.scrollTop=0;el.dispatchEvent(new Event('scroll'));});
  await page.evaluate(()=>window.fixtureEmitComment({id:'history-older',userId:'guest',text:'New comment while reading older history'}));
  await page.getByText('New comment while reading older history').waitFor();
  assert.ok(await history.evaluate(el=>el.scrollTop<=1),'new comments do not interrupt reading older history');
  await page.getByLabel('Comment',{exact:true}).focus();
  await page.evaluate(()=>{
    Object.defineProperty(window.visualViewport,'height',{configurable:true,value:300});
    Object.defineProperty(window.visualViewport,'offsetTop',{configurable:true,value:0});
    window.visualViewport.dispatchEvent(new Event('resize'));
  });
  await page.waitForFunction(()=>document.querySelector('.fv-live-canvas').style.getPropertyValue('--fv-live-keyboard-offset')==='544px');
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  assert.ok(await history.evaluate(el=>el.scrollTop<=1),'keyboard resize does not interrupt reading older history');
  await page.evaluate(()=>{
    delete window.visualViewport.height;delete window.visualViewport.offsetTop;
    window.visualViewport.dispatchEvent(new Event('resize'));
  });
  await page.waitForFunction(()=>document.querySelector('.fv-live-canvas').style.getPropertyValue('--fv-live-keyboard-offset')==='0px');
  await history.evaluate(el=>{el.scrollTop=el.scrollHeight;el.dispatchEvent(new Event('scroll'));});
  await page.evaluate(()=>window.fixtureEmitComment({id:'history-bottom',userId:'guest',text:'New comment at the bottom'}));
  await page.getByText('New comment at the bottom').waitFor();
  assert.ok(await history.evaluate(el=>el.scrollHeight-el.clientHeight-el.scrollTop<=1),'new comments stay in view when already at the bottom');
  // A keyboard can shrink the scrollable log without adding any new message.
  await page.getByLabel('Comment',{exact:true}).focus();
  await page.evaluate(()=>{
    Object.defineProperty(window.visualViewport,'height',{configurable:true,value:300});
    Object.defineProperty(window.visualViewport,'offsetTop',{configurable:true,value:0});
    window.visualViewport.dispatchEvent(new Event('resize'));
  });
  await page.waitForFunction(()=>document.querySelector('.fv-live-canvas').style.getPropertyValue('--fv-live-keyboard-offset')==='544px');
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  assert.ok(await history.evaluate(el=>el.scrollHeight-el.clientHeight-el.scrollTop<=1),'keyboard resize keeps newest comments visible at the bottom');
  await page.evaluate(()=>{
    delete window.visualViewport.height;delete window.visualViewport.offsetTop;
    window.visualViewport.dispatchEvent(new Event('resize'));
  });
  await page.goto(`${origin}${fixturePath}?view=viewer&chat=connecting`);
  const pendingInput=page.getByLabel('Comment',{exact:true});
  await pendingInput.fill('Keep this unsent');
  assert.ok(await page.getByRole('button',{name:'Send comment'}).isDisabled(),'disconnected composer cannot submit');
  await pendingInput.press('Enter');
  assert.equal(await pendingInput.inputValue(),'Keep this unsent');
  assert.equal(await page.evaluate(()=>window.fixtureSent.length),0);
  await page.goto(`${origin}${fixturePath}?view=cohost&missing=guest`);
  await page.locator('.fv-live-header').waitFor();
  assert.equal(await page.locator('.fv-cohost-square').count(),0,'absent guest must not create an empty box');
  await page.evaluate(()=>window.fixtureParticipants.push({userId:'guest',name:'Fixture Guest'}));
  await page.getByLabel('Live controls').click();
  assert.equal(await page.locator('.fv-cohost-square').count(),2,'present active co-host produces A/B boxes');
  await page.evaluate(()=>{window.fixtureParticipants=window.fixtureParticipants.filter(p=>p.userId!=='guest');});
  await page.getByLabel('Live controls').click();
  assert.equal(await page.locator('.fv-cohost-square').count(),0,'departure restores the solo stage');
  await open('host');
  await page.waitForFunction(()=>{const v=document.querySelector('.fv-live-canvas video');return v?.readyState>=2&&getComputedStyle(v).visibility==='visible';});
  // Transient waiting must not hide a decoded local preview or restore loading.
  const waiting=await page.evaluate(async()=>{
    const video=document.querySelector('.fv-live-canvas video');
    const frame=document.createElement('canvas');frame.width=video.videoWidth;frame.height=video.videoHeight;
    const context=frame.getContext('2d');context.drawImage(video,0,0);
    const pixels=context.getImageData(0,0,frame.width,frame.height).data;
    let nonBlack=false;for(let i=0;i<pixels.length;i+=4)if(pixels[i]||pixels[i+1]||pixels[i+2]){nonBlack=true;break;}
    video.dispatchEvent(new Event('waiting'));
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    return {nonBlack,visibility:getComputedStyle(video).visibility,fallback:!!document.querySelector('.fv-host-fallback')};
  });
  assert.deepEqual(waiting,{nonBlack:true,visibility:'visible',fallback:false});
  await page.getByLabel('Live controls').click();
  await page.getByRole('button',{name:'Flip camera'}).click();
  await page.locator('.fv-host-fallback').waitFor({state:'visible'});
  await page.waitForFunction(()=>window.fixtureFlipCalls>0,null,{timeout:3000});
  assert.equal(await page.evaluate(()=>window.fixtureFlipCalls),1);
  await page.getByLabel('Live controls').click();
  await page.screenshot({path:output+'/camera-switching.png'});
  await page.evaluate(()=>window.fixtureReleaseFlip());
  await page.locator('.fv-host-fallback').waitFor({state:'detached'});
  await page.waitForFunction(()=>{const v=document.querySelector('.fv-live-canvas video');return v?.readyState>=2&&getComputedStyle(v).visibility==='visible';});
  await page.goto(`${origin}${fixturePath}?view=host&camera=off`);
  const fallback=await page.locator('.fv-host-fallback').boundingBox();
  assert.deepEqual({x:fallback.x,y:fallback.y,width:fallback.width,height:fallback.height},{x:0,y:0,width:390,height:844});
  await page.screenshot({path:output+'/camera-fallback.png'});
});

test('pending follow is cancelled on room switch without blocking the next creator',async(t)=>{
  const server=await createServer({configFile:fixtureConfig,logLevel:'error'});
  await server.listen();
  t.after(()=>server.close());
  const origin=server.resolvedUrls.local[0].replace(/\/$/,'');
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
  t.after(()=>browser.close());
  const context=await browser.newContext({serviceWorkers:'block'});
  await context.route('https://**/*',route=>route.abort());
  const page=await context.newPage();
  await page.goto(origin+fixturePath+'?view=follow-switch');
  const follow=page.getByRole('button',{name:'Follow',exact:true});
  await follow.click();
  assert.equal(await follow.isDisabled(),true);
  await page.getByRole('button',{name:'Switch fixture room'}).click();
  await page.waitForFunction(()=>window.fixturePendingFollow?.[0].signal.aborted);
  await follow.click({timeout:4000});
  await page.waitForFunction(()=>window.fixturePendingFollow?.length===2);
  await page.evaluate(()=>window.fixturePendingFollow[0].resolve());
  assert.equal(await follow.isDisabled(),true);
  await page.evaluate(()=>window.fixturePendingFollow[1].resolve());
  await page.getByRole('button',{name:'Following',exact:true}).waitFor();
  assert.deepEqual(await page.evaluate(()=>window.fixturePendingFollow.map(x=>x.id)),['host','host-next']);
});
