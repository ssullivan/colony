'use strict'
// A detached, clear shelf for a paired physical intervention. The only
// difference between the two runs is the initial impulse.
const NudgeTrial=(()=>{
 const U=typeof module==='undefined'?Nudge:require('./nudge')
 const N=typeof module==='undefined'?Nests:require('./nests')
 function run(stone,angle,thrust,obstacle,push=true,distance=36){
  const p={t:0,cells:[],nests:{motion:{arrived:0,falls:0,impacts:0},
   sites:[{x:220,y:210,z:62,until:0,loose:0}],objects:[]}}
  const s=p.nests,a=angle*Math.PI/180
  function piece(x,rock){
   s.objects.push({x:220+x,y:210,z:62,stone:rock,bed:null,held:null,settled:true,vz:0})
  }
  piece(-distance,stone)
  if(obstacle)piece(-23,!stone)
  const frames=[]
  function capture(){
   frames.push(s.objects.map(o=>({x:o.x-220,y:o.y-210,z:o.z-62,spin:o.spin||0,stone:o.stone,inside:o.bed!=null})))
  }
  capture()
  if(push)U.strike(s.objects[0],a,thrust)
  for(let t=1;t<=44;t++){
   p.t=t;N.tick(p);capture()
  }
  return {frames,angle:a,...s.motion}
 }
 return {run}
})()
if(typeof module!=='undefined')module.exports=NudgeTrial
