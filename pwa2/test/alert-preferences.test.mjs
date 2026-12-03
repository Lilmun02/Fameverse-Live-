import test from 'node:test';
import assert from 'node:assert/strict';
import {createAlertPreferences} from '../src/alert-preferences.mjs';
const signal=()=>new AbortController().signal;
function fixture({row=null,error=null,wrong=false}={}){
  let writes=0;
  const result=value=>({abortSignal:async()=>({data:value,error})});
  const client={auth:{getSession:async()=>({data:{session:{user:{id:'a'},access_token:'token'}}})},from:table=>{
    assert.equal(table,'system_alert_preferences');
    return {select:()=>({eq:(field,id)=>{assert.equal(field,'user_id');assert.equal(id,'a');return {maybeSingle:()=>result(row)};}}),
    upsert:(value,options)=>{writes++;assert.equal(value.user_id,'a');assert.equal(options.onConflict,'user_id');return {select:()=>({single:()=>result({...value,user_id:wrong?'b':'a'})})};}};
  }};
  return {data:createAlertPreferences(client,'a'),writes:()=>writes};
}
test('missing preference row means not opted in, not a fabricated signup',async()=>{assert.equal(await fixture().data.load(signal()),false);});
test('saving returns only verified original account receipt',async()=>{const f=fixture();assert.equal(await f.data.save(true,signal()),true);assert.equal(f.writes(),1);await assert.rejects(fixture({wrong:true}).data.save(true,signal()),/not verified/);});
test('missing production table is an error, not a fabricated setting',async()=>{await assert.rejects(fixture({error:Error('missing table')}).data.load(signal()),/missing table/);});
