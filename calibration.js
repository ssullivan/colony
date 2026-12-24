'use strict'

// Three estimates for the same event. A delayed result scores only the
// estimates actually made at prediction time, before updating frequency counts.
const Calibration=(()=>{
 const labels=['Network','Recent cues','Long memory']
 function create(){
  return {loss:[0,0,0],tables:[.92,.994].map(decay=>({decay,
   bins:Array.from({length:8},()=>[0,0])})),seen:0}
 }
 function weights(model){
  const mass=model.loss.map((loss,i)=>(i?1:2)*Math.exp(-2*loss))
  const sum=mass.reduce((a,b)=>a+b,0)
  return mass.map(v=>.04+.88*v/sum)
 }
 function estimate(model,x,neural){
  // Observed hint, current bloom, current hazard. No season or phase labels.
  const key=Number(x[8]>0)+2*Number(x[5]>0)+4*Number(x[9]>0)
  const values=[neural]
  for(const table of model.tables){
   const [positive,total]=table.bins[key]
   values.push((positive+4*.16)/(total+4))
  }
  const mix=weights(model)
  return {key,values,value:values.reduce((s,v,i)=>s+mix[i]*v,0)}
 }
 function confirm(model,issued,label){
  model.seen++
  for(let i=0;i<3;i++)model.loss[i]=.975*model.loss[i]+(label-issued.values[i])**2
  for(const {bins,decay} of model.tables){
   for(const bin of bins){bin[0]*=decay;bin[1]*=decay}
   bins[issued.key][0]+=label;bins[issued.key][1]++
  }
 }
 // A short plan prevents a changing forecast from reversing a trip every
 // tick. Estimate travel from the body, never the environmental calendar.
 function plan(c,inputs,target,thrust){
  const m=c.mind
  const distance=x=>Math.max(0,Math.hypot(x-c.x,270-c.y)-80)
  const speed=5*(.72+.28*thrust)
  const eta=distance(785)/speed
  const home=distance(175)/speed
  const visible=inputs[6]&&!m.danger
  // Compare expected feeding with transit cost and foregone western food.
  const now=visible?Math.max(0,1-eta/40):0
  const chance=Math.max(now,m.forecast*Math.min(1,150/Math.max(eta,1)))
  const expense=.07*(eta+home)+.12*Math.max(0,120-home)
  const margin=70*chance-expense
  if(m.danger||c.e<.07*home+3)m.until=0
  else if(margin>0)m.until=c.age+(now>m.forecast?8:130)
  const east=m.until>c.age
  const goal=east?785:175
  const confidence=Math.min(.95,.7+.22*Math.abs(margin)/30)
  const x=target+(goal-target)*confidence
  const effort=distance(goal)>0 ? .72+.28*thrust:.18*thrust
  return {x,effort}
 }
 return {create,weights,estimate,confirm,labels,plan}
})()
if(typeof module!=='undefined')module.exports=Calibration
