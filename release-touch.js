'use strict'
// Choose one stroke at a time from current skin pressure, adaptation,
// sensed water motion and posture. No solid ID or collision flag.
const ReleaseTouch=(()=>{
 const names=['Continue','Coast','Reverse','Forward','Left','Right','Rise','Dive']
 function reason(c,a){
  if(c.hunter||!c.hydro?.touch||!c.hydro.eye)return 'other'
  if(a.integration?.next.asleep||a.rest)return 'rest'
  if(a.alarm||a.evade||a.startled||a.shadow?.dodge||a.relay||a.integration?.sky.hazard||a.victim)return 'danger'
  if(a.surfacing||a.contact?.ascent||c.body.breath>.22||c.body.distress>.3)return 'air'
  if(a.withdraw||a.warning?.acting)return 'withdraw'
  if(a.grazing||a.polyp||a.meal>=0||a.builder?.output||c.nest?.load!=null)return 'feeding'
  if(a.journey||a.maneuver!=null||a.look?.age||a.impact?.index)return 'plan'
  if(!c.hydro.touch.signal.some(v=>v>=.09375))return 'quiet'
  return 'ready'
 }
 function senses(c){
  const {flow,eye:e,touch:m}=c.hydro
  return [...m.signal,...m.adapt,...flow,e.forward/4,e.side/2,e.down/2,c.pitch,c.roll??0,
   c.yawRate*3,c.body.pressure,c.body.change]
 }
 function options(a){
  const {turn:u,thrust:f,dive:d,pitch:q,bank:b=0}=a
  return [[u,f,d,q,b],[u,0,0,0,b],[u,-.68,0,0,b],[u,.68,0,0,b],
   [-1,.6,0,0,b],[1,.6,0,0,b],[u,.15,-.78,-.78,b],[u,.15,.78,.78,b]]
 }
 const sigmoid=v=>1/(1+Math.exp(-v))
 function forecast(x,cmd,delta,params){
  const net=typeof module==='undefined'?ImpactBrain:require('./impact-brain')
  const {hidden,logits}=net.forward(params,x,cmd)
  hidden.push(1)
  const norm=Math.hypot(...hidden),features=hidden.map(h=>h/norm)
  const correction=delta?features.reduce((n,v,i)=>n+v*delta[i],0):0
  const base=sigmoid(logits[0])
  return {pressure:sigmoid(logits[0]+correction),pain:sigmoid(logits[1]),features,base}
 }
 function compare(x,cmd,delta,params){
  params??=typeof module==='undefined'?ReleaseWeights:require('./release-weights')
  const views=cmd.map(q=>forecast(x,q,delta,params))
  let pick=0
  const costs=views.map((v,i)=>v.pressure+3*v.pain+(i ? .18:0))
  for(let i=1;i<costs.length;i++)if(costs[i]<costs[pick])pick=i
  return {views,pick}
 }
 function learn(delta,v,felt){
  return v.features.map((x,i)=>Math.max(-.55,Math.min(.55,.995*(delta?.[i]??0)+.7*(felt-v.pressure)*x)))
 }
 function plan(p,c,a){
  if(!p.memory||!p.reinforce||!p.forecast||!p.routes||reason(c,a)!=='ready')return
  const motor=typeof module==='undefined'?Impact:require('./impact')
  const cmd=options(a),{views,pick}=compare(senses(c),cmd,c.imagine.skinDelta)
  const index=pick&&p.release.mode==='skinCoast'?1:pick
  a.release={index,chosen:views[index]}
  if(!index)return
  motor.apply(a,cmd[index])
  delete a.policy;delete a.choice;delete a.pursuit;delete a.orient
  a.behavior='Feeling a way free · '+names[index]
 }
 // The actuator has finished. Only the new receptor pulse teaches this
 // fish, never a correction counter, unchosen outcome or identity label.
 function finish(p,c,a){
  const m=c.imagine
  if(!p.memory)delete m.skinDelta
  if(!a.release)return
  const {index,chosen:v}=a.release,s=p.release
  const felt=+c.hydro.touch.raw.some(q=>q>0)
  s.counts[index]++;s.felt+=felt
  s.error+=(v.pressure-felt)**2;s.fixedError+=(v.base-felt)**2
  if(s.mode==='skin'&&p.memory&&p.reinforce&&!p.frozen){
   m.skinDelta=learn(m.skinDelta,v,felt)
   s.lessons++
  }
 }
 return {reason,senses,options,names,forecast,compare,learn,plan,finish}
})()
if(typeof module!=='undefined')module.exports=ReleaseTouch
