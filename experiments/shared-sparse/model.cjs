'use strict'
const M=require('../../mushroom')
const {labels}=require('./record.cjs')
const rate=.2
const policies=['native','bias','linear','stock512','rich512','rich2048','fixed26']
const clip=x=>Math.max(0,Math.min(1,x))

// Keep every inherited connection in the first 512 cells. Append three
// independent deterministic blocks via the production founder generator.
function expand(wires){
 let h=2166136261
 for(const v of wires)h=Math.imul(h^v.charCodeAt(0),16777619)
 let out=wires
 for(let i=1;i<=3;i++)out+=M.create(h^Math.imul(i,0x9e3779b1)).wires
 return out
}
// Min-heap of the k largest sums. Ties favor earlier cell indices.
// Order is irrelevant to this mean readout and additive update.
function projector(wires,k){
 const size=wires.length/M.fan
 const source=Uint8Array.from(wires,v=>v.charCodeAt(0)-32)
 const signed=new Float64Array(2*M.width),scores=new Float64Array(size)
 const weaker=(i,j)=>scores[i]===scores[j]?i>j:scores[i]<scores[j]
 return x=>{
  for(let i=0;i<M.width;i++){signed[i]=x[i];signed[i+M.width]=-x[i]}
  const winners=new Uint16Array(k)
  for(let i=0,j=0;i<size;i++,j+=6){
   scores[i]=signed[source[j]]+signed[source[j+1]]+signed[source[j+2]]+
    signed[source[j+3]]+signed[source[j+4]]+signed[source[j+5]]
   if(i<k){
    let n=i
    while(n>0){
     const parent=(n-1)>>1
     if(!weaker(i,winners[parent]))break
     winners[n]=winners[parent];n=parent
    }
    winners[n]=i
   }else if(weaker(winners[0],i)){
    let n=0
    for(;;){
     let child=n*2+1
     if(child>=k)break
     if(child+1<k&&weaker(winners[child+1],winners[child]))child++
     if(!weaker(winners[child],i))break
     winners[n]=winners[child];n=child
    }
    winners[n]=i
   }
  }
  return winners
 }
}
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
