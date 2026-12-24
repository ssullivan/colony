'use strict'

// Controlled cue test. Hold position and heading fixed, show food on one side
// for a tick, then remove it. Measure the proposal after a blank interval.
const Research=(()=>{
 const api=typeof module==='undefined'?{decide,remember}:require('./pond.js')
 function cue(subject,lesion){
  let turns=0,contrast=0
  const delays=[1,3,6,9,12,15]
  for(const delay of delays){
   const pair=[]
   for(const side of [-1,1]){
    const c={x:480,y:360,a:0,g:[.5,.5,.5],e:59,brain:subject.brain,deep:subject.deep,
     memory:[0,0,0,0,0],lesion}
    const scene={cells:[],food:[{x:490,y:360+side*24}]}
    api.remember(c,api.decide(scene,c))
    scene.food=[]
    for(let t=1;t<delay;t++)api.remember(c,api.decide(scene,c))
    const action=api.decide(scene,c)
    if(action.turn*side>0)turns++
    pair.push(action.turn)
   }
   contrast+=Math.abs(pair[1]-pair[0])/2
  }
  return {turns,contrast:contrast/delays.length}
 }
 return {cue}
})()
if(typeof module!=='undefined')module.exports=Research
