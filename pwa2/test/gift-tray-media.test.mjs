import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeGiftCatalog,giftTrayMediaCatalog} from '../src/live-gifts-data.mjs';
const row=(gift_id,extra={})=>({gift_id,label:gift_id,cost_coins:1,category:'classic',cinematic:false,symbol:'emoji-placeholder',...extra});
test('full tray and wishlist exclude default emoji, private test media and missing media',()=>{
 const raw=[row('rose'),row('heart'),row('fame-burst'),row('empty',{cinematic:true}),row('danger',{cinematic:true,video_url:'http://example.com/no.mp4'}),row('private',{category:'private',cinematic:true,video_url:'https://example.com/p.mp4'}),row('confirmed',{category:'fameverse',cinematic:true,cost_coins:100,video_url:'https://example.com/gift.mp4'})];
 const catalog=normalizeGiftCatalog(raw),media=giftTrayMediaCatalog(catalog);
 assert.deepEqual(media.map(g=>g.id),['confirmed']);
 assert.equal(media[0].cost,100);
 assert.equal(media[0].video,'https://example.com/gift.mp4');
 assert.ok(catalog.find(g=>g.id==='rose'));
 assert.deepEqual(giftTrayMediaCatalog(null),[]);
});
