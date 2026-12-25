'use strict'
// Local bearings and mouth range only. No destination coordinates
// or success labels. Three outputs control turn, drive and contact.
const Approach=(()=>{
 const hidden=6,stride=10,count=hidden*stride+3*(hidden+1)
 function act(w,angle,alignment,d,lip,yaw,effort,stone){
  const x=[1,Math.sin(angle),Math.cos(angle),Math.sin(alignment),Math.cos(alignment),
   Math.min(2,d/30),Math.min(2,lip/16),yaw*3,effort,+stone]
  const h=[1]
  let k=0
  for(let j=0;j<hidden;j++){
   let v=0
   for(let i=0;i<x.length;i++)v+=w[k++]*x[i]
   h.push(Math.tanh(v))
  }
  function next(){
   let v=0
   for(const q of h)v+=w[k++]*q
   return Math.tanh(v)
  }
  return {turn:next(),thrust:.5+.5*next(),grip:next()}
 }
 return {count,act}
})()
if(typeof module!=='undefined')module.exports=Approach
