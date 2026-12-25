// Local visual fixture only. No co-host backend actions are executed.
export function useCohost(){
  return {activeId:window.fixtureCohost?'guest':null,coins:window.fixtureCohost?125:null,
    ownActive:false,exchange:null,invite:null,busy:false,allowed:true,requests:[],eligible:[],error:'',
    invoke:async()=>{},dispose:async()=>{
      if(typeof window.fixtureDisposals==='number'){
        window.fixtureDisposals++;
        await new Promise(resolve=>{window.fixtureResolveDisposal=resolve;});
      }
    }};
}
