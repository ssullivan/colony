'use strict'

// A controlled bench, isolated from the pond. Use the same combined
// newborn, clock, replay stream, hunger and probe inputs in every arm.
const SynapseTrial=(()=>{
 const I=typeof module==='undefined'?Integrated:require('./integrated')
 const D=typeof module==='undefined'?Dreaming:require('./dreaming')
 const S=typeof module==='undefined'?Social:require('./social')
 const G=typeof module==='undefined'?Digestion:require('./digestion')
 const M=typeof module==='undefined'?Tasting:require('./tasting')
 const W=typeof module==='undefined'?Waters:require('./waters')
 const x=[1,0,1,0,-1,0,0,0,1,0,.3,.8]
 function bench(seed=84){
  const c={id:1,age:0,gen:0,x:400,y:180,z:25,a:0,e:90,body:{pressure:.2},fly:{events:[null,null,null]}}
  const p={cells:[c],t:0,state:seed,column:true,memory:true,signals:true,reinforce:true,language:{},fly:true,
   tasting:{mode:'learn',seed,credit:0},waters:{mode:'local'}}
  I.enable(p);S.enable(p);G.enable({basins:[p]});M.hatch(p,c)
  return {p,c}
 }
 function teach({p,c},safe){
  // Synthetic already-scored observations. No update to the awake rule.
  for(let i=0;i<24;i++)D.encode(c.temporal.mind,x,+safe)
  const pulse={id:2,kind:'sound',band:1}
  const contact=S.observe(p,c,pulse,.81,1)
  S.finish(p,c,{contact})
  for(p.t=1;p.t<=S.windowTicks;p.t++)S.finish(p,c,{
   integration:{sky:{hazard:!safe}},intake:safe&&p.t===1?32:0})
  // Isolate the oral readout with a fixed mild sample and real gut transit.
  G.swallow(p,c,{shear:{},sample:0,odor:.25},1,safe?24:-24)
  for(let i=0;i<=G.lifetime;i++){c.age++;G.tick(p,c)}
  return c
 }
 function probe(c){
  const t=structuredClone(c.temporal),m=t.mind
  t.asleep=true;t.age=201
  D.update(t,{},0,1,false)
  const candidate=m.trial||m
  const caller=S.predict(c,2,1,S.windowTicks,true)
  const a={turn:0,thrust:.5}
  S.steer(a,{...caller,level:.81,bearing:1})
  const meal=W.decide(c.mouth.coating,.25,'local',0,.1,0)
  return {dream:D.predict(candidate,x,t),replays:m.dreams,turn:a.turn,value:caller.value,
   score:meal.score,spit:meal.spit}
 }
 function experiment(seed){
  const blank=bench(seed).c,fish=teach(bench(seed),false),twin=teach(bench(seed),true)
  function run(mode='own',area='all'){
   const c=structuredClone(fish),m=c.temporal.mind
   const donor=mode==='erase'?blank:mode==='twin'?twin:fish
   const change=k=>area==='all'||area===k
   if(change('dream'))m.dream=structuredClone(donor.temporal.mind.dream)
   if(change('social'))m.social.w=structuredClone(donor.temporal.mind.social.w)
   if(change('taste'))c.mouth.coating=structuredClone(donor.mouth.coating)
   return probe(c)
  }
  return {run,fish,twin,blank}
 }
 return {bench,teach,probe,experiment}
})()
if(typeof module!=='undefined')module.exports=SynapseTrial
