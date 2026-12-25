'use strict'
// Compare short motor intentions using only a grazer's current view,
// self-motion, touch and the motor signals it was about to send.
const Impact=(()=>{
 const names=['Continue','Brake','Left','Right','Rise','Dive'],horizon=5
 function allowed(c,a){
  return !c.hunter&&!a.integration?.next.asleep&&!a.integration?.sky.hazard&&!a.rest&&!a.relay&&
   !a.evade&&!a.alarm&&!a.surfacing&&!a.withdraw&&!a.victim&&!a.contact?.ascent&&!a.rim&&
   !a.grazing&&!a.builder?.output&&!a.maneuver&&!a.imaging&&!a.look?.age&&!a.journey&&
   c.body.breath<.22&&c.body.distress<.3&&a.thrust>.12&&c.hydro?.eye&&c.hydro.touch
 }
 function eligible(c,a){
  return a.scan?.length&&allowed(c,a)&&a.scan.some(p=>p.front>0&&p.front**2+p.side**2<=26**2)
 }
 const motor=a=>[a.turn,a.thrust,a.dive,a.pitch,a.bank??0]
 function options(a){
  const [turn,thrust,dive,pitch,bank]=motor(a)
  return [[turn,thrust,dive,pitch,bank],[turn,0,dive,pitch,bank],
   [-.95,thrust,dive,pitch,bank],[.95,thrust,dive,pitch,bank],
   [turn,thrust,-.85,-.85,bank],[turn,thrust,.85,.85,bank]]
 }
 function apply(a,command){
  ;[a.turn,a.thrust,a.dive,a.pitch,a.bank]=command
 }
 function senses(c,a){
  const rays=Array(25).fill(0)
  for(const {front:f,side:s} of a.scan){
   const i=12+Math.round(Math.atan2(s,f)*20/Math.PI)
   rays[i]=Math.max(0,1-Math.hypot(f,s)/36)
  }
  const m=c.hydro,e=m.eye
  return [...rays,...m.flow,...m.touch.signal,Math.min(1,a.range/36),
   e.forward/4,e.side/2,e.down/2,c.pitch,c.roll??0,c.yawRate*3,c.body.pressure,c.body.change]
 }
 // Planning is also called by the inspector. Only commit advances time.
 function plan(p,c,a){
  if(!p.memory||!p.forecast||!p.reinforce||!p.routes||!allowed(c,a)||
   a.warning?.acting||a.startled||a.shadow?.dodge||a.maneuver!=null||a.polyp||
   a.face?.near||a.hurt?.severity>.4||c.rim.back||a.meal>=0)return
  let step=c.imagine.avoid
  if(!step){
   if(!eligible(c,a))return
   const brain=typeof module==='undefined'?ImpactBrain:require('./impact-brain')
   const cmds=options(a),{pick}=brain.compare(senses(c,a),cmds)
   const index=p.impact.mode==='impactBrake'&&pick?1:pick
   step={index,command:cmds[index],left:horizon}
  }
  a.impact=step
  if(!step.index)return
  apply(a,step.command)
  delete a.policy;delete a.choice;delete a.pursuit;delete a.orient
  a.behavior='Anticipating contact · '+names[step.index]
 }
 function commit(p,c,a){
  const sys=p.impact,m=c.imagine,q=a.impact
  if(!q){
   if(m.avoid){sys.interrupted++;delete m.avoid}
   return
  }
  if(q.left===horizon)sys.counts[q.index]++
  if(!q.index)return
  if(q.left>1)m.avoid={...q,left:q.left-1}
  else {sys.completed++;delete m.avoid}
 }
 return {names,horizon,allowed,eligible,motor,options,apply,senses,plan,commit}
})()
if(typeof module!=='undefined')module.exports=Impact
