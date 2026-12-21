export const auth={
  auth:{getUser:async()=>({data:{user:{id:'fixture'}}})},
  rpc:async()=>({data:[{user_id:'fixture',policy_version:'2026-10',decision:'accepted'}]}),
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
