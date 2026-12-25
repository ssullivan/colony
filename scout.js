'use strict'
// A look costs real strokes. The only feedback is whether the fish
// acquired a more distant surface before its patience ran out.
const Scout=(()=>{
 const limit=16,cooldown=52
 const enabled=mode=>mode==='roam'||mode==='scout'||mode==='inspect'
 const far=(o,u,v)=>o.front*u+o.side*v>=52&&Math.abs(o.side*u-o.front*v)<48
 function decide(memory,goal,points,range,q,yaw,mode){
  const s=memory??{},age=s.age??0
  const d=Math.hypot(goal.front,goal.side)
  if(s.cool||!d)return
  const u=goal.front/d,v=goal.side/d
  const improved=points.some(o=>far(o,u,v))
  if(age){
   if(improved||age>=limit)return {end:true,improved,age}
   if(!q.blocked)return
  }else{
   // Both flanks of a distant obstruction are uncertain in short sight.
   if(!q.blocked||d<64||range>48||improved)return
   if(mode==='roam'||(mode==='scout'&&(s.value??.5)<.25&&(s.skips??0)<4))return {skip:true}
  }
  const target=Math.atan2(v,u)+.24*Math.sin((age+1)*Math.PI/5)
  return {age:age+1,turn:Math.max(-1,Math.min(1,3.4*(target-.95*yaw))),thrust:.07}
 }
 function commit(m,action,sys,frozen){
  const s=m.scout
  if(action?.skip){
   sys.skips++
   m.scout={...s,skips:(s?.skips??0)+1,cool:cooldown}
  }else if(action?.end){
   sys.completed++;sys.improved+=+action.improved
   s.age=0;s.cool=cooldown;s.skips=0
   if(!frozen){
    s.value=.5*((s.value??.5)+Number(action.improved))
    s.samples=(s.samples??0)+1
   }
  }else if(action){
   if(action.age===1)sys.starts++
   sys.spent++
   m.scout={...s,age:action.age}
  }else if(s?.age){
   sys.interrupted++
   s.age=0;s.cool=cooldown
  }else if(s?.cool)s.cool--
 }
 return {enabled,decide,commit,limit,cooldown}
})()
if(typeof module!=='undefined')module.exports=Scout
