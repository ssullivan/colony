'use strict'
// The estimator accepts light on a square patch, never the list of
// objects that produced it. Each fish learns a shared local readout.
const Agency=(()=>{
 const A=typeof module==='undefined'?AdaptiveEffects:require('./adaptive-effects')
 const side=80,d=5
 function retina(){return new Uint8Array(side*side)}
 function disc(a,x,y,r){
  for(let j=Math.max(1,Math.ceil(y-r));j<=Math.min(side-2,y+r);j++){
   for(let i=Math.max(1,Math.ceil(x-r));i<=Math.min(side-2,x+r);i++){
    if((i-x)**2+(j-y)**2<=r*r)a[j*side+i]=1
   }
  }
 }
 function features(a){
  const x=Array(d).fill(0)
  // Shared two-by-two receptive fields. Distinguish a diagonal
  // from two adjacent lit pixels, pooling rotations and reflections.
  for(let k=0;k<a.length-side-1;k++){
   const u=a[k],v=a[k+1],w=a[k+side],z=a[k+side+1],n=u+v+w+z
   if(n)x[n===2&&(u===z)?4:n-1]++
  }
  return x
 }
 function visual(){
  return {w:Array(d).fill(0),P:Array.from({length:d},(_,i)=>Array.from({length:d},(_,j)=>i===j?8:0)),lessons:0,area:0}
 }
 function dot(x,y){return x.reduce((v,a,i)=>v+a*y[i],0)}
 function estimate(m,image){return Math.max(0,dot(m.w,features(image)))}
 // One grip is one unit. Recursive least squares fits those single
 // item views. Empty retinal patches give zero by construction.
 function touch(m,image){
  const x=features(image),area=(x[0]+2*x[1]+3*x[2]+4*x[3]+2*x[4])/4
  if(!area)return
  const z=m.P.map(row=>dot(row,x)),scale=1/(1+dot(x,z)),error=1-dot(m.w,x)
  for(let i=0;i<d;i++){
   m.w[i]+=z[i]*scale*error
   for(let j=0;j<d;j++)m.P[i][j]-=z[i]*scale*z[j]
  }
  m.area+=(area-m.area)/++m.lessons
 }
 // Only a fish's own randomized trials teach its intervention estimate.
 // A founder can inherit feature weights. No personal history,
 // intervention evidence or inverse covariance passes to a hatchling.
 function pack(eye){
  return {format:'colony-shell-eye-v1',weights:eye.w.slice()}
 }
 function unpack(genome){
  if(genome?.format!=='colony-shell-eye-v1'||!Array.isArray(genome.weights)||genome.weights.length!==d||
     !genome.weights.every(x=>Number.isFinite(x)&&Math.abs(x)<=4))throw Error('Invalid founder weights')
  return genome.weights.slice()
 }
 function mind(seed,weights,adaptive=false){
  const eye=visual()
  if(weights){
   eye.w=unpack(weights)
  }
  return {eye,model:adaptive?A.create(2):null,state:seed>>>0,wait:[0,0],press:[0,0],last:null,least:null}
 }
 function draw(m){
  m.state=(Math.imul(m.state,1664525)+1013904223)>>>0
  return m.state/4294967296
 }
 function rate(pair){return (1+pair[1])/(2+pair[0])}
 function predict(m,press,recent=false){
  const lifetime=rate(press?m.press:m.wait)
  if(!m.model)return lifetime
  const prediction=A.forecast(m.model[+press],lifetime)
  return recent?prediction.fast:prediction.estimate
 }
 function effect(m){return predict(m,true)-predict(m,false)}
 function prefer(m){return effect(m)>.1}
 function decide(m,explore=true,amount=null){
  const trial=explore&&(Math.min(m.press[0],m.wait[0])<1||draw(m)<.2)
  const ready=amount==null||m.least==null||amount+.5>=m.least
  return {trial,amount,press:trial?draw(m)<.5:ready&&prefer(m)}
 }
 function outcome(m,a,held){
  if(a.trial){
   const arm=a.press?m.press:m.wait
   if(m.model)A.learn(m.model[+a.press],rate(arm),held)
   arm[0]++;arm[1]+=+held
  }
  if(held&&a.amount!=null)m.least=m.least==null?a.amount:Math.min(m.least,a.amount)
  m.last={...a,held}
 }
 // The world alone resolves the rim. These are synthetic mechanics.
 function hold(type,press,roll){
  return roll<(type==='spring'?(press?.85:.15):type==='fragile'?(press?.15:.85):.85)
 }
 const types=['spring','automatic','fragile']
 return {pack,unpack,side,retina,disc,features,visual,estimate,touch,mind,draw,rate,predict,effect,prefer,decide,outcome,hold,types}
})()
if(typeof module!=='undefined')module.exports=Agency
