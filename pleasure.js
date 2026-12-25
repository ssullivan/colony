'use strict'
// Appetitive signals in the Combined brain. No packet values, energy,
// true oxygen, timers or location labels enter this module.
const Pleasure=(()=>{
 const bound=x=>Math.max(0,Math.min(1,x))
 const signals=['Pleasure','Anticipation','Better than expected','Disappointment']
 function hatch(c,parent){
  let bits=Math.imul(c.id,0x1e171ffd)>>>0
  const rand=()=>((bits=(Math.imul(bits,1664525)+1013904223)>>>0)/4294967296)
  const prior=parent?.pleasure
  const mutate=(v,span)=>Math.min(1,Math.max(-1,v+span*(rand()-rand())))
  const wires=Array.from({length:24},(_,i)=>mutate(prior?.wires[i]??0,prior?.wires?.length ? .09 : .68))
  const sensitivity=Array.from({length:3},(_,i)=>bound((prior?.sensitivity[i]??.8)+(prior?.sensitivity ? .08 : .2)*(rand()-rand())))
  c.pleasure={wires,sensitivity,expected:Array(6).fill(0),liking:0,habituation:0,error:0,
   air:c.body.distress,pressure:c.temporal.pressure,meals:0,learned:0,last:null}
 }
 function enable(w,mode='full'){
  if(!['full','feel','off'].includes(mode))throw Error('Unknown pleasure mode')
  if(mode==='off')return w
  for(const p of w.basins){
   if(!p.digestion||!p.integrated)throw Error('Pleasure needs a body and delayed digestion')
   if(p.pleasure)continue
   p.pleasure={mode,meals:0,lessons:0,relief:0,rest:0,food:0}
   for(const c of p.cells)hatch(c)
  }
  return w
 }
 // Record improvements once. A steady comfortable body provides no stream
 // of new rewards. Recovery affects current sensation, never a food label.
 function tick(p,c){
  const m=c.pleasure,s=p.pleasure
  const relief=bound(m.air-c.body.distress)*m.sensitivity[1]
  const rest=bound(m.pressure-c.temporal.pressure)*m.sensitivity[2]
  m.air=c.body.distress;m.pressure=c.temporal.pressure
  m.liking=bound(.88*m.liking+relief+rest)
  m.error*=.80;m.habituation*=.986
  s.relief+=relief;s.rest+=rest
  if(!p.memory)m.expected.fill(0)
 }
 function drive(m,hunger){
  return (.15+.85*bound(hunger))*(1-.74*m.habituation)
 }
 function reaction(m,hunger,signal,credit){
  const gain=drive(m,hunger)
  const liking=bound(signal*m.sensitivity[0])*gain
  m.liking=bound(m.liking+liking)
  m.habituation=bound(m.habituation+.7*liking)
  m.meals++
  // Credit is the existing learner's distribution over remembered bites.
  // Group repeated colours before updating so order cannot change the error.
  const shares=Array(6).fill(0)
  for(const {kind,share} of credit)shares[kind]+=share
  let expected=0,mass=0
  for(let i=0;i<shares.length;i++){
   expected+=shares[i]*m.expected[i]*gain
   mass+=shares[i]
  }
  const error=mass?liking-expected:null
  if(mass){
   for(let i=0;i<shares.length;i++)m.expected[i]=bound(m.expected[i]+.55*shares[i]*error)
   m.learned++
  }
  m.error=error??0
  m.last={liking,expected:mass?expected:null,error}
  return m.last
 }
 function digest(p,c,signal,credit){
  const s=p.pleasure
  const lesson=reaction(c.pleasure,c.body.hunger,signal,s.mode==='full'?credit:[])
  s.meals++;s.food+=lesson.liking;s.lessons+=+(lesson.error!=null)
 }
 function want(m,hunger,kind){
  return drive(m,hunger)*(m.expected[kind]??0)
 }
 function project(c,nerves,targets){
  const m=c.pleasure
  let anticipation=0
  for(const o of targets)anticipation=Math.max(anticipation,(o.want||0)*(o.strength||0))
  const signals=[m.liking,anticipation,Math.max(0,m.error),Math.max(0,-m.error)]
  for(let i=0;i<24;i++)nerves[i]+=m.wires[i]*signals[i%4]
  return signals
 }
 return {signals,enable,hatch,tick,drive,reaction,digest,want,project}
})()
if(typeof module!=='undefined')module.exports=Pleasure
