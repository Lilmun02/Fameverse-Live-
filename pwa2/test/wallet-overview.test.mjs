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
