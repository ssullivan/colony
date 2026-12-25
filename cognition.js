'use strict'

// Experimental controller. Only the observation and the swimmer's own recent
// motion are available to the planner. No map or simulator calls in rollouts.
const Cognition=(()=>{
 const depth=typeof module==='undefined'?Column:require('./column.js')
 const plastic=typeof module==='undefined'?Plasticity:require('./plasticity.js')
 const tau=2*Math.PI
 const wrap=(d,w)=>d>w/2?d-w:d< -w/2?d+w:d
 const clamp=(x,limit)=>Math.max(-limit,Math.min(limit,x))
 const commands=[null,[-1,.92],[0,.92],[1,.92],[-1,.23],[1,.23]]
 function experience(){
  return {motion:{turn:0,speed:0,u:0,v:0,steps:0,error:0},
   values:Array(16*commands.length).fill(0),visits:Array(16*commands.length).fill(0),updates:0}
 }

 // Cross-attention over up to four contacts. Direction is in the body frame.
 // Hunger and recurrent activity modulate the query. Keys encode proximity,
 // heading and side. The weighted values feed the original three receptors.
 function priority(t,hunger,memory){
  return (15+3*hunger)*t.strength+(2+(memory?.[0]||0))*t.front+
   (memory?.[1]||0)*t.side+4*(t.taste||0)+1.6*(t.want||0)
 }
 function attend(candidates,inputs,memory){
  let total=0
  for(const item of candidates){
   item.weight=Math.exp(priority(item,inputs[5],memory)+4*(item.loopBias||0))
   total+=item.weight
  }
  for(const item of candidates){
   item.weight/=total
   const signal=item.weight*item.strength
   inputs[0]+=signal*(1-item.side)/2
   inputs[1]+=signal*Math.max(0,item.front)
   inputs[2]+=signal*(1+item.side)/2
  }
 }
 function state(target){
  const angle=Math.atan2(target.side,target.front)
  return (Math.round(8*angle/tau)+8)%8
 }
 function forecast(model,c,turn,thrust,points){
  let x=0,y=0,a=c.a
  const speed=model.speed*thrust
  // Hold the command for six ticks, then coast on the resulting heading.
  for(let i=0;i<12;i++){
   if(i<6)a+=model.turn*turn
   x+=speed*Math.cos(a)+model.u
   y+=speed*Math.sin(a)+model.v
   if(points)points.push([x,y])
  }
  return {x,y}
 }
 // Match the last observed contact in the swimmer's translated frame.
 // A lost contact or an implausible jump starts a new track.
 function track(c,target,evade){
  const old=c.track
  if(!old||old.evade!==evade)return {vx:0,vy:0}
  const dx=target.x-old.x,dy=target.y-old.y
  if(dx*dx+dy*dy>36)return {vx:0,vy:0}
  return {vx:.35*old.vx+.65*dx,vy:.35*old.vy+.65*dy}
 }
 function advanceTrack(c,action,dx,dy){
  const t=action.choice?.target
  c.track=t&&action.velocity?{x:t.x-dx,y:t.y-dy,evade:action.evade,...action.velocity}:null
 }
 function plan(p,c,action,targets,inspect,evade=false){
  const learner=c.experience
  const model=p.forecast&&learner?.motion.steps>=6?learner.motion:null
  if(!targets.length||(!model&&!p.reinforce))return
  action.evade=evade
  const target=targets.reduce((best,t)=>t.weight>best.weight?t:best)
  if(model&&p.tracking!==false)action.velocity=track(c,target,evade)
  const aimX=target.x+12*(action.velocity?.vx||0)
  const aimY=target.y+12*(action.velocity?.vy||0)
  const offset=(state(target)+(evade?8:0))*commands.length
  const options=action.deep?[]:null
  let best=-Infinity
  const inherited=[action.turn,action.thrust]
  for(let i=0;i<commands.length;i++){
   const [turn,thrust]=commands[i]||inherited
   let score=i===0 ? .06 : 0
   if(model){
    const {x,y}=forecast(model,c,turn,thrust)
    // Expected progress, normalized to typical travel over the horizon.
    const remaining=p.column?Math.hypot(aimX-x,aimY-y,(target.z||0)-12*c.vz):Math.hypot(aimX-x,aimY-y)
    score+=(evade?-1:1)*(target.dist-remaining)/24
   }
   const key=offset+i
   // With a forecast, the deep policy already has a motion-based prior.
   // Without one, retain the fast directional estimates during practice.
   if(p.reinforce&&(!options||(p.prior??!p.forecast))){
    const visits=learner?.visits[key]||0
    const value=learner?.values[key]||0
    score+=model ? .22*value : value+.36/Math.sqrt(1+visits)
   }
   if(options)options.push({turn,thrust,key,index:i,target,score})
   else if(score>best){
    best=score
    action.choice={turn,thrust,key,index:i,target}
   }
  }
  if(options)action.choice=plastic.choose(p,c,action,options)
  action.base=inherited
  action.turn=action.choice.turn
  action.thrust=action.choice.thrust
  if(p.column)depth.steer(p,c,action,target,model?forecast(model,c,...inherited):null)
  if(inspect&&model){
   action.path=[]
   forecast(model,c,action.turn,action.thrust,action.path)
  }
 }

 // Incrementally fit angular response and swim speed. The smoothed residual
 // estimates local drift, including the effect of a changing current.
 function learnMotion(m,turn,thrust,da,dx,dy,a,heading){
  const angle=a+m.turn*turn
  const ex=dx-m.u-m.speed*thrust*Math.cos(angle)
  const ey=dy-m.v-m.speed*thrust*Math.sin(angle)
  const rate=m.steps<8 ? .5 : .07
  m.error+=rate*(Math.hypot(ex,ey)-m.error)
  if(Math.abs(turn)>.01)m.turn+=rate*(da/turn-m.turn)
  const forward=(dx-m.u)*Math.cos(heading)+(dy-m.v)*Math.sin(heading)
  if(thrust>.16)m.speed=Math.max(0,Math.min(6,m.speed+rate*(forward/thrust-m.speed)))
  m.u=clamp(m.u+.12*(dx-m.speed*thrust*Math.cos(heading)-m.u),.65)
  m.v=clamp(m.v+.12*(dy-m.speed*thrust*Math.sin(heading)-m.v),.65)
  m.steps++
 }
 function learn(p,c,action,x,y,a,w,h){
  const exp=c.experience??=experience()
  const cue=action.motionCue
  const dx=cue?.dx??wrap(c.x-x,w),dy=cue?.dy??wrap(c.y-y,h),da=cue?.yaw??wrap(c.a-a,tau)
  if(p.forecast)advanceTrack(c,action,dx,dy)
  if(p.forecast)learnMotion(exp.motion,action.turn,action.thrust,da,dx,dy,a,c.a)
  if(!p.reinforce||!action.choice)return
  const {key,target}=action.choice
  const tx=target.x-dx,ty=target.y-dy
  const vertical=cue?(target.z||0)-cue.dz:(target.z||0)-c.z+action.startDepth
  const dist=p.column?Math.hypot(tx,ty,vertical):Math.hypot(tx,ty)
  // A contextual bandit estimates immediate reward per action and bearing.
  // A threat reverses the reward sign and uses its own eight contexts.
  const reward=clamp((action.evade?-1:1)*(target.dist-dist)/3,1.5)
  action.progress=reward
  if(action.deep&&!(p.prior??!p.forecast))return
  const step=Math.max(.12,1/++exp.visits[key])
  exp.values[key]+=step*(reward-exp.values[key])
  exp.updates++
 }
 return {priority,attend,plan,learn,experience,forecast,advanceTrack}
})()
if(typeof module!=='undefined')module.exports=Cognition
