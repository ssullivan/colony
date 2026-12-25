'use strict'
const {expand,projector}=require('./projection')
const {labels}=require('./record.cjs')
const rate=.2
const policies=['native','bias','linear','stock512','rich512','rich2048','fixed26']
const clip=x=>Math.max(0,Math.min(1,x))

const rich=f=>f.x.slice(0,26).concat(f.cues)
function model(policy,wires){
 if(policy==='native')return {code:()=>null,read:()=>0,update:()=>{}}
 const wide=policy==='rich2048'||policy==='fixed26'
 const sparse=policy!=='bias'&&policy!=='linear'
 const units=sparse?(wide?2048:512):policy==='bias'?1:49
 const rows=Array.from({length:labels.length},()=>new Float64Array(units))
 const project=sparse?projector(wide?expand(wires):wires,policy==='rich2048'?104:26):null
 function code(f){
  if(sparse)return project(policy==='stock512'?f.x:rich(f))
  if(policy==='bias')return [1]
  const vector=[1,...rich(f)]
  let sum=0
  for(const v of vector)sum+=v*v
  const length=Math.sqrt(sum)
  return vector.map(v=>v/length)
 }
 function read(x,k){
  let value=0
  const w=rows[k]
  if(sparse){
   for(const j of x)value+=w[j]
   return value/x.length
  }
  for(let i=0;i<x.length;i++)value+=x[i]*w[i]
  return value
 }
 function update(x,k,residual){
  const w=rows[k],delta=rate*(residual-read(x,k))
  if(sparse)for(const j of x)w[j]+=delta
  else for(let i=0;i<x.length;i++)w[i]+=delta*x[i]
 }
 return {code,read,update}
}
module.exports={expand,projector,model,policies,clip,rate,rich}
