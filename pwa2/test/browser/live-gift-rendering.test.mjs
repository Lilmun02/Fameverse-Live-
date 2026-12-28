import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const css=name=>readFileSync(new URL('../../src/'+name,import.meta.url),'utf8');

test('mobile gift overlay fits sender and animation without stage crop or background, independent of CSS import order',async t=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
  t.after(()=>browser.close());
  for(const width of [320,390,412]){
    const page=await browser.newPage({viewport:{width,height:844},isMobile:true,hasTouch:true});
    try{
      for(const order of [['live-gifts.css','viewer-live.css'],['viewer-live.css','live-gifts.css']]){
        await page.setContent('<meta name="viewport" content="width=device-width, initial-scale=1"><style>'+order.map(css).join('\n')+'</style><div class="fv-live-canvas"><video id="stage"></video><div class="fv-live-gift-playback" role="status"><video id="animation"></video><div class="fv-gift-sender">Creator with long name sent a cinematic gift</div></div></div>');
        const actual=await page.evaluate(()=>{
          const stage=document.querySelector('#stage'), animation=document.querySelector('#animation'), overlay=animation.parentElement;
          const bounds=animation.getBoundingClientRect(), area=overlay.getBoundingClientRect(), sender=overlay.querySelector('.fv-gift-sender').getBoundingClientRect();
          return {stageFit:getComputedStyle(stage).objectFit, mediaFit:getComputedStyle(animation).objectFit, mediaBackground:getComputedStyle(animation).backgroundColor, overlayBackground:getComputedStyle(overlay).backgroundColor, decoration:getComputedStyle(overlay.querySelector('.fv-gift-sender')).textDecorationLine, inside:bounds.width>0&&bounds.height>0&&bounds.left>=area.left&&bounds.right<=area.right+0.5&&bounds.top>=area.top&&bounds.bottom<=sender.top+0.5&&sender.bottom<=area.bottom+0.5};
        });
        assert.deepEqual(actual,{stageFit:'cover',mediaFit:'contain',mediaBackground:'rgba(0, 0, 0, 0)',overlayBackground:'rgba(0, 0, 0, 0)',decoration:'none',inside:true});
      }
    }finally{await page.close();}
  }
});
