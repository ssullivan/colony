'use strict'
// A shared candidate policy with a private grip calibration, brace head
// and one object file per swimmer. Nothing here receives the pond.
const Builder=(()=>{
 const weights=typeof module==='undefined'?BuilderWeights:require('./builder-weights')
 const dot=(x,row)=>row.reduce((a,v,i)=>a+x[i]*v,0)
 const clip=x=>Math.max(-1,Math.min(1,x))
 function forward(input,net=weights){
  const h=[1,...net[0].map(row=>Math.tanh(dot(input,row)))]
  return net[1].map(row=>dot(h,row))
 }
 function choose(candidates,carrying,calibration=0,net){
  let best=null
  for(const [i,o] of candidates.entries()){
   const x=[1,o.angle/Math.PI,Math.abs(o.angle)/Math.PI,o.d/96,clip(o.z/20),
    clip(o.vz/2),Math.min(1,o.mouth/38),+carrying,+o.rim,o.confidence]
   const [value,turn,drive,dive,grip]=forward(x,net)
   if(value>(best?.value??0))best={i,value,turn:clip(turn),thrust:Math.max(0,clip(drive)),dive:clip(dive),grip:grip+calibration}
  }
  return best
 }
 function hatch(){
  return {focus:null,calibration:0,brace:[.1,.45],trials:0,searches:0,seenAgain:0,empty:0,last:null}
 }
 function hold(m,amount){
  return 1/(1+Math.exp(-dot([1,Math.min(8,amount)],m.brace)))
 }
 function learn(m,amount,held){
  const e=Number(held)-hold(m,amount)
  m.brace[0]+=e*.65
  m.brace[1]+=e*.12*Math.min(8,amount)
  m.trials++
 }
 // Restricted to relative observations. A remembered target does not
 // have an object index. Only a visible object can enter the mouth.
 function recall(previous,observations,obscured,erase){
  if(!previous||erase)return {}
  const near=observations.find(o=>!o.rim&&o.stone===previous.stone&&
   Math.hypot(o.x-previous.x,o.y-previous.y,o.z-previous.z)<4)
  if(near)return {seenAgain:previous.age>0}
  if(!obscured)return {empty:true}
  if(previous.age>=32)return {}
  return {hidden:{...previous,age:previous.age+1}}
 }
 function gate(t){return t*.071}
 function covered(t,x,y){return Math.cos(Math.atan2(y,x)-gate(t))>.12}
 return {forward,choose,hatch,hold,learn,recall,gate,covered}
})()
if(typeof module!=='undefined')module.exports=Builder
