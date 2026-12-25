import test from 'node:test';
import assert from 'node:assert/strict';
import {loadWalletOverview} from '../src/recovered/wallet-read.js';

const funding={data:[{total_balance:'15',cash_backed_coins:'10',promo_coins:'5'}]};
function fixture({switched=false,missingFunding=false,denied=false}={}) {
  let checks=0;
  const reads=[];
  return {
    reads,
    auth:{getUser:async()=>({data:{user:{id:denied||(++checks===2&&switched)?'other':'me'}}})},
    rpc(name,args) {
      reads.push([name,args]);
      if(name==='get_my_coin_funding_breakdown')return Promise.resolve(missingFunding?{data:[]}:funding);
      if(name==='get_creator_payout_summary')return Promise.reject(Error('Network failure'));
      assert.equal(name,'get_creator_coin_exchange_history');
      return Promise.resolve({data:null,error:{message:'Unavailable'}});
    }
  };
}

test('an unavailable earnings or exchange read does not hide verified coin funding',async()=>{
  const client=fixture();
  assert.deepEqual(await loadWalletOverview(client,'me'),{
    total:15,purchased:null,cash:10,promo:5,earnings:null,
  });
  assert.deepEqual(client.reads.map(([name])=>name),[
    'get_my_coin_funding_breakdown','get_creator_payout_summary','get_creator_coin_exchange_history',
  ]);
});
test('a missing funding record or account change never renders a balance',async()=>{
  await assert.rejects(loadWalletOverview(fixture({missingFunding:true}),'me'),/Wallet unavailable/);
  await assert.rejects(loadWalletOverview(fixture({switched:true}),'me'),/Account changed/);
  const denied=fixture({denied:true});
  await assert.rejects(loadWalletOverview(denied,'me'),/Account changed/);
  assert.deepEqual(denied.reads,[]);
});

test('progressive wallet reads require funding, preserve unknown purchase provenance and verify account each time',async()=>{
  let releaseHistory,awaitFunding;
  const history=new Promise(resolve=>releaseHistory=resolve);
  const published=new Promise(resolve=>awaitFunding=resolve);
  const updates=[];
  const client={auth:{getUser:async()=>({data:{user:{id:'me'}}})},
    rpc(name){
      if(name==='get_my_coin_funding_breakdown')return Promise.resolve(funding);
      if(name==='get_creator_payout_summary')return Promise.resolve({data:[{withdrawable_cents:2700}]});
      assert.equal(name,'get_creator_coin_exchange_history');
      return history;
    }};
  const pending=loadWalletOverview(client,'me',{onProgress:value=>{updates.push(value);awaitFunding()}});
  await published;
  assert.deepEqual(updates[0],{total:15,purchased:null,cash:10,promo:5,earnings:2700});
  releaseHistory({data:[{id:'exchange'}]});
  assert.equal((await pending).purchased,null);
  assert.equal(updates.at(-1).purchased,null);
});

test('wallet progress never publishes after a different signed-in account is verified',async()=>{
  let account='me',releaseHistory,awaitFunding;
  const history=new Promise(resolve=>releaseHistory=resolve);
  const published=new Promise(resolve=>awaitFunding=resolve);
  const updates=[];
  const client={auth:{getUser:async()=>({data:{user:{id:account}}})},
    rpc(name){
      if(name==='get_my_coin_funding_breakdown')return Promise.resolve(funding);
      if(name==='get_creator_payout_summary')return Promise.resolve({data:[{withdrawable_cents:2700}]});
      return history;
    }};
  const pending=loadWalletOverview(client,'me',{onProgress:value=>{updates.push(value);awaitFunding()}});
  await published;
  // Allow the two initial reads to settle before modeling a switched session.
  await new Promise(resolve=>setImmediate(resolve));
  const count=updates.length;
  account='other';
  releaseHistory({data:[]});
  await assert.rejects(pending,/Account changed/);
  assert.equal(updates.length,count);
});
