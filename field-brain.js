'use strict'
// The same forward pass as python/colony_physics/field_school.py.
// Only the initial fit is shared. Each swimmer keeps its own recent
// activations, prediction queue and changes to the 13 readout parameters.
const FieldBrain=(()=>{
 const params=typeof module==='undefined'?FieldWeights:require('./field-weights')
 const sigmoid=x=>1/(1+Math.exp(-x))
 const zero=Array(12).fill(0)
 function dot(w,x){
  let n=0
  for(let i=0;i<w.length;i++)n+=w[i]*x[i]
  return n
 }
 function input(bin,light,contrast,pressure){
  return [bin/8-1,light/32-1,contrast/32-1,pressure/32-1]
 }
 function read(model,h){return dot(model['readout.weight'][0],h)+model['readout.bias'][0]}
 function current(x){
  const w=params.current
  const h=w['encoder.weight'].map((row,i)=>Math.tanh(dot(row,x)+w['encoder.bias'][i]))
  return sigmoid(read(w,h))
 }
 function predict(x,state){
  const w=params.recurrent,prior=state?.past.at(-1)?.field?.h??zero
  const input=w['encoder.weight_ih_l0'],hidden=w['encoder.weight_hh_l0']
  const bi=w['encoder.bias_ih_l0'],bh=w['encoder.bias_hh_l0']
  const h=[]
  for(let i=0;i<12;i++){
   const r=sigmoid(bi[i]+dot(input[i],x)+bh[i]+dot(hidden[i],prior))
   const j=i+12,k=i+24
   const z=sigmoid(bi[j]+dot(input[j],x)+bh[j]+dot(hidden[j],prior))
   const n=Math.tanh(bi[k]+dot(input[k],x)+r*(bh[k]+dot(hidden[k],prior)))
   h.push(z*prior[i]+(1-z)*n)
  }
  const logit=read(w,h),delta=state?.personal
  let correction=delta?.[12]??0
  if(delta)for(let i=0;i<12;i++)correction+=delta[i]*h[i]
  return {h,base:sigmoid(logit),forecast:sigmoid(logit+correction)}
 }
 function learn(s,old,outcome){
  const delta=s.personal??=Array(13).fill(0)
  const error=.012*(outcome-old.forecast)
  for(let i=0;i<13;i++){
   const value=.999*delta[i]+error*(i===12?1:old.h[i])
   delta[i]=Math.max(-.5,Math.min(.5,value))
  }
 }
 return {input,current,predict,learn}
})()
if(typeof module!=='undefined')module.exports=FieldBrain
