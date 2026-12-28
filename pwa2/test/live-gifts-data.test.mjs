import test from 'node:test';
import assert from 'node:assert/strict';
import {giftRecipients,normalizeGiftCatalog,summarizeSupporters,createLiveGiftData} from '../src/live-gifts-data.mjs';
const room={id:'room',host:{id:'host'}},participants=[{userId:'host'},{userId:'guest'}];
test('solo host cannot send; co-host is an eligible other recipient only when present',()=>{
 assert.deepEqual(giftRecipients(room,{id:'host'},null,participants),[]);
 const ceo='7380401f-ee3a-4d06-a2e9-5248c56c9d6c';
 assert.deepEqual(giftRecipients({host:{id:ceo}},{id:ceo},null,[]),[ceo]);
 assert.deepEqual(giftRecipients(room,{id:'host'},'guest',participants),['guest']);
 assert.deepEqual(giftRecipients(room,{id:'guest'},'guest',participants),['host']);
 assert.deepEqual(giftRecipients(room,{id:'viewer'},'absent',participants),['host']);
});
test('catalog rejects invalid and private test gifts; supporters derive only from receipts',()=>{
 const row={gift_id:'rose',label:'Rose',cost_coins:1,category:'classic'};
 assert.deepEqual(normalizeGiftCatalog([row,{...row,gift_id:'test',category:'private'},{...row,cost_coins:0}]).map(x=>x.id),['rose']);
 assert.deepEqual(summarizeSupporters([{sender_user_id:'a',coins_spent:1},{sender_user_id:'b',coins_spent:3},{sender_user_id:'a',coins_spent:4}]),[{id:'a',coins:5},{id:'b',coins:3}]);
});
test('real RPC is invoked once only for an eligible recipient and accepted policy',async()=>{
 const calls=[];
 const owner='7380401f-ee3a-4d06-a2e9-5248c56c9d6c';
 const q=value=>({select(){return this},eq(){return this},maybeSingle(){return this},abortSignal:async()=>({data:value})});
 const client={auth:{getSession:async()=>({data:{session:{user:{id:owner},access_token:'fixture'}}})},from:()=>q({id:'room',host_user_id:'host',status:'live'}),rpc:(name,args)=>{calls.push([name,args]);return q([{wallet_balance:4,level:1}]);}};
 const d=createLiveGiftData({client,userId:owner,room,policy:async()=> 'accepted',fetchImpl:async(_url,options)=>{calls.push(['send_fameverse_gift',JSON.parse(options.body)]);return Response.json([{wallet_balance:4,level:1}]);}}),signal=new AbortController().signal;
 await assert.rejects(d.send({gift:{id:'rose'},recipient:owner,allowed:[owner],signal}));
 assert.deepEqual(calls,[]);
 const unauthorized=createLiveGiftData({client,userId:'viewer',room,policy:async()=> 'accepted'});
 await assert.rejects(unauthorized.send({gift:{id:'rose'},recipient:'viewer',allowed:['viewer'],signal}));
 assert.deepEqual(await d.send({gift:{id:'rose'},recipient:'host',allowed:['host'],signal}),{balance:4,level:1});
 assert.deepEqual(calls,[['send_fameverse_gift',{p_room_id:'room',p_gift_id:'rose',p_quantity:1}]]);
});
