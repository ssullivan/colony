'use strict'

// A linear readout of overlapping signed features. Orthogonal codes
// keep opposite lessons about two food classes from cancelling out.
const Flavor=(()=>{
 const width=8
 const code=Array.from({length:6},(_,k)=>Array.from({length:width},(_,i)=>{
  const bits=i&(k+1)
  return 1-2*((bits^(bits>>1)^(bits>>2))&1)
 }))
 const weights=rows=>Array.from({length:rows},()=>Array(width).fill(0))
 function read(w,k,row=0){
  let y=0
  for(let i=0;i<width;i++)y+=w[row][i]*code[k][i]
  return y
 }
 function add(w,k,delta,row=0){
  for(let i=0;i<width;i++)w[row][i]+=delta*code[k][i]/width
 }
 function train(w,k,target,rate,row=0){
  add(w,k,rate*(target-read(w,k,row)),row)
 }
 return {weights,read,add,train}
})()
if(typeof module!=='undefined')module.exports=Flavor
