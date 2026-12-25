'use strict'
const TempoLab=(()=>{
 const T=typeof module==='undefined'?Tempo:require('./tempo')
 const U=typeof module==='undefined'?Nudge:require('./nudge')
 const W=typeof module==='undefined'?AimWeights:require('./aim-weights')
 // Both copies see the same aligned shell at a clear shelf.
 const cue=U.cue(0,false,34),x=T.encode(cue,14,0)
 function practice(duration,breaks=0){
  const m=T.hatch(),touch=U.hatch(42)
  touch.w[1]=W.push.slice()
  for(let j=0;j<6;j++){
   T.learn(m,x,false,24,false)
   U.learn(touch,cue,false,true,.14)
   T.learn(m,x,true,duration,false)
   U.learn(touch,cue,true,true,U.cost)
  }
  // Match the length to the preceding push so interruption risk
  // can change without introducing a shorter interruption lesson.
  for(let j=0;j<breaks;j++)T.learn(m,x,true,duration,true)
  return {m,touch}
 }
 function test(fish,erase=false,swap=null){
  const m={...fish.m}
  if(swap)m.duration=swap.m.duration
  if(erase)m.duration=T.hatch().duration
  return T.estimate(m,x,fish.touch,'tempo')
 }
 return {practice,test,x}
})()
if(typeof module!=='undefined')module.exports=TempoLab
