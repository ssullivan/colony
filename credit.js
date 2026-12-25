'use strict'
// Semi-Markov Q-learning at actual placements. The only feedback is the
// result of our own action. The nest requirement and inventory stay outside.
const Credit=(()=>{
 const rate=.5,effort=.32,decay=.99
 function hatch(weights){
  return {w:weights.map(row=>row.slice()),updates:0,pending:null,last:null}
 }
 // Interpolate nearby experiences. A weak shared bias generalizes to
 // views farther away. The last receptive field saturates at six.
 function encode(amount){
  const x=[.2,0,0,0,0,0,0,0],v=Math.min(6,Math.max(0,amount))
  x[1+Math.floor(v)]=1-(v%1)
  if(v<6)x[2+Math.floor(v)]=v%1
  return x
 }
 const dot=(x,w)=>x.reduce((n,a,i)=>n+a*w[i],0)
 // Optional exploration samples close decisions more often. Repeating
 // a similar view gradually cools its own private softmax temperature.
 function curiosity(seed){
  return {bits:Math.imul(seed^0x9767cb1,0x9e3779b1)>>>0,exposure:Array(8).fill(0)}
 }
 function sample(q,amount,gap){
  const x=encode(amount),temperature=.095/Math.sqrt(1+dot(x,q.exposure))
  q.bits=(Math.imul(q.bits,1664525)+1013904223)>>>0
  for(let i=0;i<x.length;i++)q.exposure[i]+=x[i]
  return q.bits/4294967296<1/(1+Math.exp(-gap/temperature))
 }
 function scores(m,amount){
  const x=encode(amount)
  return m.w.map(w=>dot(x,w))
 }
 function settle(m,future,alpha){
  const p=m.pending,w=m.w[+p.press],x=encode(p.amount)
  const error=p.reward+future-dot(x,w)
  const scale=alpha*error/dot(x,x)
  for(let i=0;i<x.length;i++)w[i]+=x[i]*scale
  m.pending=null
  m.updates++
  return error
 }
 function decide(m,amount,t,same,initial,alpha=rate,explore=null){
  const before=m.updates
  let error=null
  if(m.pending){
   const future=same?decay**(t-m.pending.t)*Math.max(...scores(m,amount)):0
   error=settle(m,future,alpha)
  }
  const [wait,push]=scores(m,amount)
  const press=explore??(m.curiosity?sample(m.curiosity,amount,push-wait):push>wait)
  const base=scores({w:initial},amount)
  m.last={amount,t,wait,push,press,error,changed:press!==(base[1]>base[0]),updated:m.updates>before}
  return press
 }
 function observe(m,held,alpha=rate){
  const r=m.last
  r.reward=Number(held)-(r.press?effort:0)
  r.held=held
  if(!alpha)return
  m.pending={t:r.t,amount:r.amount,press:r.press,reward:r.reward}
  if(held){
   r.error=settle(m,0,alpha)
   r.updated=true
  }
 }
 return {hatch,encode,scores,decide,observe,rate,effort,decay,curiosity}
})()
if(typeof module!=='undefined')module.exports=Credit
