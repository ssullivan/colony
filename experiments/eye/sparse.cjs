'use strict'
// Experimental visual expansion, installed only in an isolated Node process.
// Each parent or founder owns its weights. Both eyes use the same wiring.
const {create,cells,fan,k,width,outputs}=require('../../visual-sparse')
function install(mode){
 const U=require('../../unified'),E=require('../../retina')
 const states=new WeakMap(),{encode,train}=E,reset=U.reset
 const stats={eyes:0,active:0,dark:0,partial:0,updates:0,change:0}
 U.reset=m=>{
  reset(m)
  states.set(m.unified.visual,create(m.seed))
 }
 E.encode=(w,eyes,prepared,spatial)=>{
  const z=encode(w,eyes,prepared,spatial),state=states.get(w)
  if(!state)throw Error('Missing private visual state')
  for(let side=0;side<2;side++){
   const f=z.fields[side],a=f.sparse=state.expand(f)
   stats.eyes++;stats.active+=a.wins.length
   if(!a.wins.length)stats.dark++
   else if(a.wins.length<k)stats.partial++
   a.direct=new Float64Array(outputs)
   for(let i=0;i<outputs;i++){
    const j=2*i+side
    a.direct[i]=mode==='both'?Math.atanh(Math.max(-1+1e-15,Math.min(1-1e-15,z.images[j]))):0
    z.images[j]=Math.tanh(a.direct[i]*state.gain[i]+a.out[i]*state.gain[i+12])
   }
  }
  return z
 }
 E.train=(w,fields,images,gradient,spatial)=>{
  const state=states.get(w),g=state.gain,change=new Float64Array(24),direct=Array(24)
  const limit=x=>Math.min(2,Math.max(-2,x))
  for(let side=0;side<2;side++){
   const a=fields[side].sparse
   for(let i=0;i<outputs;i++){
    const j=2*i+side,d=.012*gradient[j]*(1-images[j]**2)
    direct[j]=gradient[j]*g[i]
    change[i]+=d*a.direct[i];change[i+12]+=d*a.out[i]
    for(let b=0;b<a.wins.length;b++){
     const at=a.wins[b]*outputs+i,v=d*g[i+12]*a.values[b]
     state.w[at]=limit(state.w[at]+v)
     stats.change+=Math.abs(v)
    }
   }
  }
  if(mode==='both')train(w,fields,images,direct,spatial)
  for(let i=0;i<24;i++)g[i]=limit(g[i]+change[i])
  stats.updates++
 }
 return {stats,states,restore(){E.encode=encode;E.train=train;U.reset=reset}}
}
module.exports={create,install,cells,fan,k,width,outputs}
