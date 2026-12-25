'use strict'

// A two-input, six-output policy. The writer feels a recent meal or
// threat. Only a scalar team return arrives after a partner has acted.
const ShellWriter=(()=>{
 const offsets=[0,4,8,11,14,null]
 const empty=()=>[offsets.map(()=>0),offsets.map(()=>0)]
 function odds(w,input){
  const scores=offsets.map((_,i)=>Math.exp(+(input.intake>0)*w[0][i]+(+input.hazard)*w[1][i]))
  const sum=scores.reduce((a,b)=>a+b)
  return scores.map(v=>v/sum)
 }
 function choose(w,input,u){
  const prob=odds(w,input)
  let action=0
  while(action<prob.length-1&&u>=prob[action])u-=prob[action++]
  return {prob,action,x:[+(input.intake>0),+input.hazard]}
 }
 function feedback(w,trace,reward){
  // Policy gradient through the sampled choice. No glyph or label reaches
  // the update, and there is no optimization through the other fish.
  for(let j=0;j<2;j++)for(let i=0;i<offsets.length;i++){
   const delta=trace.x[j]*reward*(+(trace.action===i)-trace.prob[i])
   w[j][i]=Math.min(5,Math.max(-5,w[j][i]+.7*delta))
  }
 }
 return {offsets,empty,odds,choose,feedback}
})()
if(typeof module!=='undefined')module.exports=ShellWriter
