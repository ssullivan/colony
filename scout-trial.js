'use strict'
// Observation schedules and interventions belong to the detached trial.
// Both swimmers receive the same sight limit at each physical stroke.
const ScoutTrial=(()=>{
 const [T,F]=typeof module==='undefined'?[WayfindingTrial,ForkTrial]:
  [require('./wayfinding-trial'),require('./fork-trial')]
 function swim(pool,c,mode='scout',config={}){
  const {side=-1,size=0,opening=12,record=false,history=null}=config
  const forms=F.layout(side,size)
  let learned,firstBlocked=false
  const course={forms,plane:301,
   sight:t=>t>=opening&&t<opening+2?80:t<4?40:28,
   before(fish,t){
    if(!t&&history)fish.imagine.scout={...history}
    if(mode==='erase'&&t===opening+2)delete fish.imagine.reefMap
   },
   after(a,t){
    if(!t)firstBlocked=!!a.journey?.blocked
    if(mode==='still'&&a.look?.turn!=null)a.turn=0
   },
   finish(fish){
    const s=fish.imagine.scout
    learned={value:s?.value??.5,samples:s?.samples??0,skips:s?.skips??0}
   }}
  const policy=['erase','still'].includes(mode)?'inspect':mode
  const run=T.swim(pool,c,policy,{...config,course})
  return {...run,mode,learned,firstBlocked,correct:run.entry===-side,...(record?{side,forms,opening}:{})}
 }
 function train(pool,c,clear,practice,rounds=3){
  let history=null
  for(let k=0;k<rounds;k++){
   const r=swim(pool,c,'scout',{history,practice,side:k%2?1:-1,heading:0,opening:clear?10+k%5:Infinity,limit:20})
   history=r.learned
  }
  return history
 }
 return {swim,train}
})()
if(typeof module!=='undefined')module.exports=ScoutTrial
