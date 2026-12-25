export const auth={
  auth:{getUser:async()=>({data:{user:{id:'fixture'}}})},
  rpc:async(name)=>{
    if(name==='get_creator_coin_exchange_history'&&new URLSearchParams(location.search).has('pending-wallet-exchange')){
      await new Promise(resolve=>window.fixtureResolveHistory=resolve);
    }
    return {data:{
    get_my_coin_funding_breakdown:[{total_balance:window.fixtureCoinBalance??55,cash_backed_coins:(window.fixtureCoinBalance??55)-15,promo_coins:15}],
    get_creator_payout_summary:[{withdrawable_cents:2700}],
    get_creator_coin_exchange_history:[],
    get_my_fameverse_policy_status:[{user_id:'fixture',policy_version:'2026-10',decision:new URLSearchParams(location.search).has('unsigned')?'unsigned':'accepted'}],
  }[name]};},
  from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:{user_id:'fixture',balance:55}})})})}),
  functions:{invoke:async (name,{body})=>{
    if(name!=='stripe-checkout-session')throw Error('Unexpected endpoint');
    (window.fixtureRequests??=[]).push(body);
    if(body.action==='config')return {data:{environment:'test',checkout_enabled:true,packs:[
      {id:'fixture-pack',label:'Fixture pack',coins:10000,currency:'USD',price_cents:499},
    ]}};
    if(body.action==='create'&&body.pack_id==='fixture-pack')return {data:{checkout_url:'https://checkout.stripe.com/fixture'}};
    throw Error('Unexpected request');
  }},
};
