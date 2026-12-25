'use strict'
// Private mixture of predictors. Each asks how long a colour's last
// outcome remains informative. A later touch scores all three before
// replacing that colour's observation. No season or colony ID is read.
const Reliability=(()=>{
 const times=[20000,340,22],prior=[.5,.3,.2]
 const limit=.72
 function hatch(){
  return {weights:prior.slice(),by:Array(4).fill(null),repeats:0,loss:0,fixedLoss:0}
 }
 function estimate(m,k,age,weights=m?.weights??prior){
  const last=m?.by[k]
  if(!last)return .5
  const dt=Math.max(0,age-last.age)
  let retention=0
  for(let j=0;j<times.length;j++)retention+=weights[j]*Math.exp(-dt/times[j])
  return .5+.94*(last.harm-.5)*retention
 }
 function learn(context,k,age,pulse){
  const m=context.reliability??=hatch()
  const harm=Number(pulse>.15),last=m.by[k]
  if(last){
   const risk=estimate(m,k,age)
   m.loss+=(risk-harm)**2
   m.fixedLoss+=(estimate(m,k,age,prior)-harm)**2
   m.repeats++
   const dt=Math.max(0,age-last.age)
   // Likelihood of the observed event. A little probability flows back
   // to the prior after every update so a changed regime can recover.
   const likelihood=times.map(t=>.5+(last.harm===harm?.47:-.47)*Math.exp(-dt/t))
   const total=harm?risk:1-risk
   m.weights=m.weights.map((w,j)=>.98*w*likelihood[j]/total+.02*prior[j])
  }
  m.by[k]={age,harm}
 }
 // The same amount of risk buys the same detour in every sea.
 const cost=(view,risk)=>view.range+48*risk
 return {times,prior,limit,hatch,estimate,learn,cost}
})()
if(typeof module!=='undefined')module.exports=Reliability
