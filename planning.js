'use strict'

// v103. Receding horizon steering in the fish's forward/right frame.
// Only the range sensor sees the pond. No imagined move advances the sea.
const Planning=(()=>{
 const browser=typeof module==='undefined'
 const W=browser?Wayfinding:require('./wayfinding')
 const R=browser?ReefMap:require('./reef-map')
 const limit=24,fee=.000012
 const clip=(x,l=-1,h=1)=>Math.max(l,Math.min(h,x))
 const angle=x=>Math.atan2(Math.sin(x),Math.cos(x))
 function hatch(short){
  return {horizon:short?1:limit,map:[],choices:0,blocked:0,detours:0,back:0,steps:0,last:null}
 }
 function observe(p,c,a,s){
  if(!p.routes||!p.ledges||!c.hydro?.eye||!(a.range>=16))return
  const mem=c.deliberation.planning
  const r=a.route?.kind==='meal'?a.route:null
  const visible=s.targets[0]
  // An occasional survey keeps occluded surfaces available during a turn.
  if(!r&&!visible&&(c.age+c.id)%6)return
  const scan=a.scan??W.sense(p,c,a.range)
  const points=R.merge(mem.map,scan,a.range,c.body.pressure)
  a.survey103=points
  if(!(c.experience?.motion.steps>=6)||c.body.breath>.3||a.face?.near)return
  if(!r&&!visible)return
  const t=r?{front:r.front/r.distance,side:r.side/r.distance,dist:r.distance,z:r.vertical,
   strength:r.confidence,taste:0,route:true}:visible
  if(t.dist<18||Math.abs(t.z)>36)return
  const goal={front:t.front*t.dist,side:t.side*t.dist}
  const distance=Math.hypot(goal.front,goal.side)
  if(distance<16)return
  const u=goal.front/distance,v=goal.side/distance
  const blocked=points.some(q=>{
   const f=q.front*u+q.side*v
   return f>0&&f<distance&&Math.abs(q.side*u-q.front*v)<14
  })
  // In open water the ordinary v102 brain still chooses among visible prey.
  if(!blocked&&!r)return
  const path=blocked?R.paths(goal,points,true):[]
  const model=W.body(c)
  s.trip={goal,distance,points,path,model,blocked,t,horizon:mem.horizon}
 }
 // A path is a suggestion. Roll out the body response for each sequence,
 // retargeting the fins at every imagined stroke as the heading changes.
 function rollout(q,id,code){
  const {model:b,goal,path,points,distance,horizon}=q
  const speed=clip(b.speed,.65,4.5)
  let f=0,s=0,a=0,yaw=b.yaw,effort=0,clearance=90*90,left=distance,first
  let j=0,steps=0
  const trace=[[0,0]]
  const bend=path[Math.min(3,path.length-1)]
  const sign=bend&&bend[1]*goal.front-bend[0]*goal.side<0?-1:1
  const lateral=Math.atan2(goal.side,goal.front)+sign*1.48
  for(let i=0;i<horizon;i++){
   let x=goal.front,y=goal.side
   const retreat=id===9&&i<4&&Math.abs(angle(lateral-a))>.86&&points.some(pt=>pt.front>0&&pt.front**2+pt.side**2<19**2)
   if(id!==7&&path.length){
    while(j<path.length&&Math.hypot(path[j][0]-f,path[j][1]-s)<12+speed*1.8)j++
    if(j<path.length)[x,y]=path[j]
   }
   // The back-out option turns while reversing, then makes lateral
   // space before rejoining the path. It must pay for lost progress.
   const wide=id===9&&Math.abs(s*goal.front-f*goal.side)<19*distance
   const err=angle((wide?lateral:Math.atan2(y-s,x-f))-a)
   const turn=clip(3.4*(err-.95*yaw)+.08*code[2])
   const drive=retreat?-.5:clip(Math.cos(err),.12,id===10?.42:.88+.06*code[1])
   if(!i)first={turn,thrust:drive}
   yaw+=.56*(b.turn*turn-yaw)
   a+=yaw
   f+=speed*drive*Math.cos(a)+b.driftF
   s+=speed*drive*Math.sin(a)+b.driftS
   effort+=Math.abs(drive)
   for(const pt of points)clearance=Math.min(clearance,(pt.front-f)**2+(pt.side-s)**2)
   left=Math.hypot(goal.front-f,goal.side-s)
   steps++
   if(i%3===2||left<12||clearance<64||i===horizon-1)trace.push([f,s])
   if(left<12||clearance<64)break
  }
  return {first,steps,near:Math.sqrt(clearance),left,gain:distance-left,effort,trace}
 }
 function propose(q,base,code){
  const options=q.blocked?[[7,'Direct'],[8,'Bend'],[9,'Back out'],[10,'Ease']]:[[7,'Direct'],[10,'Ease']]
  return options.map(([id,name])=>{
   const future=rollout(q,id,code)
   const m={...base,...future.first,brake:future.first.thrust<0?1:0}
   if(id===9&&m.thrust>=0)name='Swing wide'
   return {id,name,m,code,target:{t:q.t},future}
  })
 }
 function score(q,o){
  const z=o.future
  // A collision can dominate immediate progress. Charge projected effort,
  // and retain the learned one-stroke judge for pain, breathing and food.
  const risk=clip((14-z.near)/6,0,1)
  const scale=Math.max(1,q.model.speed*q.horizon)
  const value=(z.gain-.1*z.effort)/scale-2.4*risk+(z.left<12?.35:0)
  o.score=.25*o.score+value
  return [clip(z.gain/scale),risk]
 }
 function commit(c,a,d){
  const m=d.planning,r=a.review102
  if(a.survey103)m.map=a.survey103
  if(!r?.trip)return
  const q=r.trip,o=r.selected
  m.choices++;m.steps+=r.steps;m.blocked+=+q.blocked
  m.detours+=+(q.blocked&&o.id!==7);m.back+=+(o.m.thrust<0)
  const cost=fee*r.steps
  d.energy+=cost;c.e-=cost
  m.last={age:c.age,goal:q.goal,blocked:q.blocked,points:q.points.map(t=>[t.front,t.side]),
   paths:r.last.map(({name,score,future:z})=>({name,score,trace:z.trace,gain:z.gain,near:z.near,steps:z.steps}))}
 }
 function move(c){
  const m=c.deliberation.planning,eye=c.hydro?.eye
  if(m.map.length)m.map=eye?R.advance(m.map,c.yawRate,eye.forward,eye.side):[]
 }
 return {hatch,observe,propose,score,commit,move,limit,fee}
})()
if(typeof module!=='undefined')module.exports=Planning
