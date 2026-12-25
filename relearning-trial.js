'use strict'

// Matched exposures. All readouts see the same sequence of water, meals
// and delayed reactions. Neither chamber is part of the live simulation.
const RelearningTrial=(()=>{
 const P=typeof module==='undefined'?Plumes:require('./plumes')
 const B=typeof module==='undefined'?Body:require('./body')
 const D=typeof module==='undefined'?Digestion:require('./digestion')
 const R=typeof module==='undefined'?Relearning:require('./relearning')
 const regions=typeof module==='undefined'?Regions:require('./regions')
 const modes=Object.keys(R.modes)
 function chamber(p,site,state,z){
  const q={...p,cells:[],regions:structuredClone(p.regions),plumes:null}
  q.regions[site].state=state
  P.enable({basins:[q]})
  const [,x,y]=regions.sites[site]
  const water=P.sample(q,{x,y,z})
  const energy=[1,2].map(k=>regions.nutrition(q,site,k))
  return {x,y,z,water,energy,better:energy[0]>energy[1]?1:2}
 }
 function prepare(w,site,z){
  const pair=(p,i)=>[0,1].map(s=>chamber(p,i,s,z))
  return {home:pair(w.basins[0],0),away:pair(w.basins[1],site)}
 }
 function run(animal,env,bloom,first=1,crowded=false,rule='trace'){
  const p={memory:true,reinforce:true,context:true,plumes:{mode:'cautious'},
   digestion:{mode:'trace',bites:0,aversive:0,lag:0,meals:0,absorbed:0,tagged:0,overlap:0,matched:0,ambiguous:0},
   relearning:{mode:'adaptive',rule,samples:0,weight:0,chosen:0,fast:0,slow:0}}
  let c=structuredClone({body:animal.body,gut:animal.gut,palate:animal.palate,nose:animal.nose,strategy:animal.strategy})
  c.e=80;c.body.pressure=B.pressure(env.home[0].z)
  Object.assign(c.gut,{packets:[],full:0,nausea:0,relief:0})
  D.empty(c.palate)
  c.nose.level.fill(0);c.nose.sense.fill(0)
  function stay(room,ticks,meal){
   const {x,y,z,water,energy}=room
   Object.assign(c,{x,y,z})
   for(let t=0;t<ticks;t++){
    P.inhale(c.nose,water);D.tick(p,c)
    const k=meal?.(t)
    if(k)D.swallow(p,c,{shear:{choice:null}},k,energy[k-1])
   }
  }
  // Alternate the training order, then give both flavors twice in each
  // bloom. Within a pair there are 26 ticks between bites.
  for(const i of [animal.id%2,1-animal.id%2])
   stay(env.home[i],352,t=>t===32||t===218?1:t===58||t===192?2:0)
  const away=env.away[bloom],home=env.home[bloom]
  function read(sense){
   const values=[1,2].map(k=>R.predict(c.palate.flex,sense,k,D.familiar(p,c,k,sense),'adaptive'))
   const [a,b]=values
   const fast=a.fast-b.fast,familiar=a.slow-b.slow
   return {fast,familiar,fixed:(fast+familiar)/2,adaptive:a.chosen-b.chosen,weight:(a.weight+b.weight)/2}
  }
  stay(away,48)
  const initial=c,steps=[]
  for(let i=0;i<=4;i++){
   const kind=i%2?first:3-first
   if(i&&crowded){
    // Restart from arrival for each prefix so no future bite can affect
    // the assessment after an earlier meal.
    c=structuredClone(initial)
    stay(away,130+4*(i-1),t=>t%4===0&&t<4*i?(t%8===0?first:3-first):0)
   }else if(i)stay(away,130,t=>t===0?kind:0)
   // Probe a brief return after each bite without erasing the away
   // experience. Receptors settle for an equal time in both samples.
   const probe=room=>{
    const nose={...c.nose,level:c.nose.level.slice(),sense:c.nose.sense.slice()}
    for(let t=0;t<48;t++)P.inhale(nose,room.water)
    return read(nose.sense)
   }
   steps.push({kind:i?kind:0,signal:i?D.history(c.palate)[0].signal:0,
    away:probe(away),home:probe(home)})
  }
  return {steps,away:away.better,home:home.better}
 }
 return {prepare,run,modes}
})()
if(typeof module!=='undefined')module.exports=RelearningTrial
