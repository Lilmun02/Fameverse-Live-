import test from 'node:test';
import assert from 'node:assert/strict';
import {staffGiftSpendable} from '../src/live-gifts-data.mjs';
test('CEO gift spendability is promo only and fail closed',()=>{
 for(const invalid of [null,undefined,NaN,-1,1.5,'1000',Infinity])assert.equal(staffGiftSpendable(invalid),null);
 assert.equal(staffGiftSpendable(0),0);
 assert.equal(staffGiftSpendable(100),100);
 assert.equal(staffGiftSpendable(1000),1000);
});
