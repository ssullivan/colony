'use strict'

// A small, plastic radial basis network learns a value for each flavor
// in each experienced odor neighborhood. The blend is trained only on
// predictions actually made before a reaction.
const Relearning=(()=>{
 const column=typeof module==='undefined'?Column:require('./column')
 const regions=typeof module==='undefined'?Regions:require('./regions')
 const modes={adaptive:'Learned blend',fixed:'Equal blend',fast:'Fast only',familiar:'Familiar only'}
 const conditions={...modes,ordered:'Order and timing',fifo:'Oldest bite'}
 const limit=8
 const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x))
 // Food, not its eater, carries this state. Three simulated diets have
 // different rates of uptake. The target is local to the particle.
 function condition(p,f){
  if(!f||f.hand||f.mineral||f.bud!=null)return
  const target=regions.nutrition(p,regions.zone(f),f.kind)
  if(f.payload==null){f.payload=target;return}
  const speed=clamp(.5+column.temperature(f)/25,.6,1.6)
  f.payload+=(target-f.payload)*speed/[28,56,84][f.kind]
 }
 const logs=new WeakMap()
 const history=m=>logs.get(m)||[]
 function clear(m){
  m.units=[];m.advantage=0;m.count=0;logs.delete(m)
 }
 function hatch(p,c,parent){
  let state=(p.relearning.seed^Math.imul(c.id,0xd68bd879))>>>0
  const draw=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296)
  const gene=(key,a,b)=>{
   const old=parent?.palate.flex[key]
   return old==null?a+(b-a)*draw():clamp(old+.12*(b-a)*(draw()-draw()),a,b)
  }
  const m=c.palate.flex={width:c.nose.width,rate:gene('rate',.6,.96),sensitivity:gene('sensitivity',1.4,3.8),
   retention:gene('retention',.65,.94)}
  clear(m)
 }
 function enable(w,mode='adaptive'){
  for(const p of w.basins){
   if(p.relearning)continue
   if(!p.plumes||!conditions[mode])throw Error('Relearning needs a scent world and a valid mode')
   const rule=mode==='ordered'||mode==='fifo'?mode:'trace'
   p.relearning={since:p.t,condition:mode,rule,mode:rule==='trace'?mode:'adaptive',seed:(p.state^0xc74d2183)>>>0,samples:0,fast:0,slow:0,chosen:0,weight:0}
   for(const c of p.cells)hatch(p,c)
   for(const f of p.food)condition(p,f)
  }
  return w
 }
 const distance=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2+(a[3]-b[3])**2
 // Inspection and attention both read the same model without fitting it.
 function predict(m,scent,kind,slow,mode){
  let sum=0,value=0,edge=0
  for(const u of m.units){
   const mass=u.mass[kind]
   if(!mass)continue
   const d=distance(scent,u.center)/m.width**2
   const w=Math.min(1,mass)*Math.exp(-d)
   sum+=w;value+=w*u.values[kind];edge+=w*u.advantage
  }
  const fast=(.10*slow+value)/(.10+sum)
  const evidence=.4*m.advantage+.6*edge/(.25+sum)
  const trust=1/(1+Math.exp(-m.sensitivity*evidence))
  const weight=mode==='adaptive'?trust:mode==='fast'?1:mode==='fixed'?.5:0
  return {slow,fast,weight,chosen:slow+weight*(fast-slow)}
 }
 function learn(m,r,share,signal){
  if(!r.prediction||share<.025)return
  const {fast,slow,chosen,weight}=r.prediction
  let unit,nearest=m.width**2
  for(const u of m.units){
   const d=distance(r.scent,u.center)
   if(d<nearest){nearest=d;unit=u}
  }
  if(!unit){
   unit={center:r.scent.slice(),values:[0,0,0],mass:[0,0,0],advantage:0}
  }else{
   m.units.splice(m.units.indexOf(unit),1)
   for(let k=0;k<4;k++)unit.center[k]+=.18*share*(r.scent[k]-unit.center[k])
  }
  m.units.unshift(unit)
  if(m.units.length>limit)m.units.pop()
  const i=r.kind
  const alpha=m.rate*share
  unit.values[i]+=alpha*(signal-unit.values[i])
  unit.mass[i]=Math.min(4,unit.mass[i]+share)
  const delta=clamp((slow-signal)**2-(fast-signal)**2,-1,1)
  const keep=1-(1-m.retention)*share
  m.advantage=clamp(keep*m.advantage+share*delta,-3,3)
  unit.advantage=clamp(keep*unit.advantage+share*delta,-3,3)
  m.count++
  logs.set(m,[{kind:i,age:r.age,signal,share,weight,slow,fast,chosen},...history(m).slice(0,7)])
 }
 return {displayLog:logs,history,modes,conditions,limit,condition,enable,hatch,clear,predict,learn}
})()
if(typeof module!=='undefined')module.exports=Relearning
