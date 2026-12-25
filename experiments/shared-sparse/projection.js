'use strict'

const SparseProjection=(()=>{
const M=typeof module==='undefined'?Mushroom:require('../../mushroom')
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
 if(!Number.isInteger(size)||!Number.isInteger(k)||k<1||k>size)throw RangeError('Invalid sparse projection')
 const source=Uint8Array.from(wires,v=>v.charCodeAt(0)-32)
 const signed=new Float64Array(2*M.width),scores=new Float64Array(size)
 const weaker=(i,j)=>scores[i]===scores[j]?i>j:scores[i]<scores[j]
 return x=>{
  if(x.length!==M.width)throw RangeError('Expected 48 sparse inputs')
  for(let i=0;i<M.width;i++){
   if(!Number.isFinite(x[i]))throw RangeError('Non-finite sparse input '+i)
   signed[i]=x[i];signed[i+M.width]=-x[i]
  }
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
return {expand,projector}
})()
if(typeof module!=='undefined')module.exports=SparseProjection
