'use strict'

// A one-decision intervention and a separate population comparison.
// Leave alarm reflexes, release costs and environmental signals in place.
const {pond,step,setPredation,decide}=require('./pond')
const column=require('./column')
const seeds=['delta','shelf','kelp','tide','coral','inlet']
const threshold=.01
function changed(a,b){
 return ['turn','thrust','dive'].some(k=>Math.abs(a[k]-b[k])>=threshold)
}
function run(seed,mute){
 const p=pond(seed,true,'mixed','column',true,true)
 setPredation(p,true)
 if(mute)p.muteScent=true
 const probes={samples:0,exposed:0,responses:0,hungerSamples:0,hungerResponses:0}
 const ids=new Set()
 let livingTicks=0
 while(p.cells.length&&p.t<3000){
  livingTicks+=p.cells.length
  step(p)
  if(mute)continue
  // Counterfactual next commands from the same post-deposit snapshot.
  for(const c of p.cells){
   probes.samples++
   const scent=column.withoutPeers(p,c)
   if(scent){
    probes.exposed++
    if(changed(decide(p,c),decide({...p,probeScent:scent},c))){
     probes.responses++
     ids.add(c.id)
    }
   }
   if(p.t%100===0){
    probes.hungerSamples++
    if(changed(decide(p,c,undefined,0),decide(p,c,undefined,1)))probes.hungerResponses++
   }
  }
 }
 return {seed,mute,ticks:p.t,living:p.cells.length,livingTicks,births:p.births-54,
  alarmTicks:p.race.alarms,...(mute?{}:{...probes,receivers:ids.size})}
}
const results=[]
for(const seed of seeds)for(const mute of [false,true]){
 const r=run(seed,mute)
 results.push(r)
 console.error(seed,mute,r.living,r.alarmTicks,r.responses,r.receivers)
}
console.log(JSON.stringify({threshold,results},null,2))
