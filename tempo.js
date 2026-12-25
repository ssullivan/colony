'use strict'
// Two predictions per action. The clock counts this swimmer's own
// committed strokes, including carrying and watching a piece settle.
const Tempo=(()=>{
 const U=typeof module==='undefined'?Nudge:require('./nudge')
 const modes=['tempo','untimed','timeonly']
 const price=.012,alpha=.42
 const dot=(w,x)=>w.reduce((s,n,i)=>s+n*x[i],0)
 function hatch(){
  const pair=()=>[Array(6).fill(0),Array(6).fill(0)]
  return {duration:pair(),risk:pair(),active:null,last:null,lessons:0}
 }
 function stats(){
  const row=()=>({ended:0,broken:0,ticks:0,unseen:0})
  return {carry:row(),push:row(),changed:0,byTime:0,byRisk:0,censored:0}
 }
 function encode(cue,mouth,z){
  return [...cue,Math.min(1,mouth/48),Math.min(1,Math.abs(z)/20)]
 }
 function predict(m,x,j){
  const ticks=Math.min(100,Math.max(0,dot(m.duration[j],x)))
  const risk=Math.min(1,Math.max(0,dot(m.risk[j],x)))
  return {ticks,risk}
 }
 function estimate(m,x,handling,mode){
  const raw=U.values(handling,x)
  const rows=raw.map((value,j)=>{
   const {ticks,risk}=predict(m,x,j)
   const credit=value*(1-(mode==='timeonly'?0:risk))
   return {value,ticks,risk,score:credit-(mode==='untimed'?0:price*ticks)}
  })
  const odds=(a,b)=>1/(1+Math.exp((a-b)/.16))
  const [a,b]=rows
  return {rows,probability:odds(a.score,b.score),base:odds(a.value,b.value),
   untimed:odds(a.value*(1-a.risk),b.value*(1-b.risk)),
   timeonly:odds(a.value-price*a.ticks,b.value-price*b.ticks)}
 }
 // Only the local RNG copy advances during planning.
 function decide(m,x,handling,mode){
  const r=estimate(m,x,handling,mode)
  U.choose(handling,x)
  const random=handling.bits/4294967296
  const push=random<r.probability
  return {x,push,probability:r.probability,changed:push!==(random<r.base),
   byTime:mode!=='untimed'&&push!==(random<(mode==='tempo'?r.untimed:r.base)),
   byRisk:mode!=='timeonly'&&push!==(random<(mode==='tempo'?r.timeonly:r.base))}
 }
 function fit(w,x,target){
  const scale=alpha*(target-dot(w,x))/dot(x,x)
  for(let i=0;i<x.length;i++)w[i]+=x[i]*scale
 }
 function learn(m,x,push,ticks,broken){
  fit(m.duration[+push],x,Math.min(100,ticks))
  fit(m.risk[+push],x,+broken)
  m.lessons++
 }
 function finish(m,s,outcome){
  const {x,push,ticks,probability}=m.active
  const broken=outcome==='interrupted'
  learn(m,x,push,ticks,broken)
  m.last={push,ticks,outcome,probability}
  m.active=null
  const row=push?s.push:s.carry
  row.ended++;row.broken+=+broken;row.ticks+=ticks;row.unseen+=+(outcome==='unseen')
 }
 // Call before processing contact. Replacing a target closes the old
 // intention first. A remembered match counts even under the kelp.
 function step(m,s,b){
  const next=b?.decision
  if(m.active&&!m.active.contact&&(next||!b?.path))finish(m,s,'interrupted')
  if(next){
   m.active={x:next.x,push:next.push,ticks:0,contact:false,probability:next.probability}
   s.changed+=+next.changed;s.byTime+=+next.byTime;s.byRisk+=+next.byRisk
  }
  if(m.active)m.active.ticks++
 }
 function observe(m,s,touch){
  const a=m.active
  if(!a)return
  if(touch.watch||touch.carry)a.contact=true
  else if(a.contact){
   // A missed track is a real time observation, with no delivery label.
   const unknown=a.push&&touch.missed>a.missed
   finish(m,s,unknown?'unseen':touch.last.delivered?'delivered':'missed')
   return
  }
  a.missed=touch.missed
 }
 return {modes,price,hatch,stats,encode,predict,estimate,decide,learn,step,observe}
})()
if(typeof module!=='undefined')module.exports=Tempo
