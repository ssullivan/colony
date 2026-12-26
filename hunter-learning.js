'use strict'

// The only lasting learned information in a hunter is its private readout
// weights. A sighting and one active eligibility trace expire at resolution.
const Hunt=(()=>{
 const forecast=typeof module==='undefined'?Intercept:require('./intercept')
 const search=typeof module==='undefined'?Patient:require('./patient')
 const names=['Wait','Pursue','Lead']
 const burst=4,patience=12
 const modes=['learn','fixed','success','shuffled','off','absolute']
 const recent=new WeakMap()
 const clamp=(x,r=1)=>Math.max(-r,Math.min(r,x))
 const dot=(a,b)=>a.reduce((v,w,i)=>v+w*b[i],0)
 const zeros=n=>Array(n).fill(0)
 const blank=()=>({value:names.map(()=>zeros(16)),aim:[zeros(5),zeros(5)]})
 const mind=()=>({w:blank(),eye:null,pending:null,updates:0,aims:0})
 const counts=()=>({ready:0,seen:0,encounters:0,waits:0,held:0,empty:0,found:0,departures:0,
  launched:0,fromCover:0,leads:0,landed:0,defended:0,missed:0,lost:0,switched:0,interrupted:0,
  rival:0,died:0,incidental:0,blocked:0,abort:0,travel:0,trained:0,aims:0})
 function hatch(c){if(c.hunter)c.hunt90=mind()}
 function enable(w,mode='learn'){
  if(!modes.includes(mode)||w.basins.some(p=>!p.social||!p.pain))throw Error('Choose a Combined sea and a hunting mode')
  for(const p of w.basins){
   if(!p.hunt90)p.hunt90={mode,counts:counts(),since:p.t}
   else if(p.hunt90.mode!==mode){
    for(const c of p.cells)if(c.hunt90)interrupt(p,c,'interrupted')
    p.hunt90.mode=mode
   }
   for(const c of p.cells)if(c.hunter&&!c.hunt90)hatch(c)
  }
  return w
 }
 function record(p,c,e,outcome,payoff=null,error=null){
  const log=recent.get(p)||[]
  log.unshift({t:p.t,id:c.id,kind:e.kind,cover:e.cover,steps:e.steps,outcome,payoff,error})
  if(log.length>48)log.pop()
  recent.set(p,log)
 }
 function interrupt(p,c,reason){
  const m=c.hunt90
  if(!m)return
  if(c.rival&&reason!=='interrupted')(typeof module==='undefined'?Rivals:require('./rivals')).clear(c)
  forecast.clear(c)
  if(c.patient)search.stop(c)
  if(m.pending){
   p.hunt90.counts[m.pending.kind===0?'abort':reason]++
   record(p,c,m.pending,reason)
  }
  m.pending=m.eye=null
 }
 // Round a visible relative target into the hunter's frame. No prey ID,
 // true swimming velocity, world position or future motion enters the model.
 function sight(t){
  const q=x=>Math.round(x*2)/2
  return [q(t.front*t.dist),q(t.side*t.dist),q(t.z)]
 }
 function rotate(v,yaw){
  const u=Math.cos(yaw),s=Math.sin(yaw)
  return [v[0]*u+v[1]*s,v[1]*u-v[0]*s,v[2]]
 }
 function track(eye,target,other){
  if(!eye||!target)return null
  const delta=target.map((v,i)=>v-eye.expected[i])
  const gap=Math.hypot(...delta)
  if(gap>11||other&&Math.hypot(...other.map((v,i)=>v-eye.expected[i]))<=gap+3)return null
  return delta.map((v,i)=>.65*v+.35*eye.speed[i])
 }
 function choiceFeatures(c,a,target,speed,cover){
  const d=target?Math.max(1,Math.hypot(...target)):1
  return [1,+cover,+!!target,target?clamp(d/50):0,target?target[0]/d:0,
   target?Math.abs(target[1])/d:0,target?Math.abs(target[2])/d:0,
   speed?clamp(Math.hypot(...speed)/4):0,c.body.hunger,c.body.breath,c.body.pressure,
   c.hydro?.skin?.light??0,c.nose.sense[0],c.nose.sense[1],a.hidden[0],a.hidden[1]]
 }
 function aimFeatures(v){
  const side=clamp(v[1]/2),down=clamp(v[2]/1.5)
  return [side,down,side*Math.abs(side),down*Math.abs(down),side*clamp(v[0]/4)]
 }
 // Seeded exploration consumes no weather, reproduction or attack draws.
 function coin(c,t){
  let n=Math.imul(c.id,0x9e3779b1)^Math.imul(t,0x85ebca6b)
  n=Math.imul(n^(n>>>16),0x7feb352d)
  return ((n^(n>>>15))>>>0)/4294967296
 }
 function values(m,x){
  return m.w.value.map(row=>clamp(dot(row,x)))
 }
 const available=(p,c)=>!!(p.hunt90&&p.hunt90.mode!=='off'&&p.memory&&c.hunt90)
 // Called by Arms after breathing and digestion have first refusal. Pure
 // even when a camera, a decoder or the brain inspector repeats a decision.
 function plan(p,c,a,cover,steer,deep){
  if(!available(p,c)||!a.ready90||a.integration.next.asleep||a.surfacing||c.body.distress>.4)return false
  const m=c.hunt90,old=m.pending
  const target=a.sight90,other=a.second90
  const speed=track(m.eye,target,other)
  const d=target?Math.hypot(...target):Infinity
  const x=choiceFeatures(c,a,target,speed,cover)
  const value=values(m,x)
  const h=a.hunt90={target,speed,cover,x,value}
  if(a.victim||p.life100&&a.meal>=0)return false
  const projected=forecast.plan(p,c,a,h)
  // A committed lunge gets four strokes, then one new look at the
  // target. Reassess on the following stroke after the weights settle.
  if(old?.kind>0&&(!speed||old.steps>=burst))return false
  if(old?.kind===0&&(target||!cover||old.steps>=patience))return false
  if(c.patient&&!old){
   const sample=coin(c,p.t+104)
   if(c.patient.ambush){
    if(search.brain.plan(c,a,h,steer,sample))return true
   }else if(d>42&&search.plan(c,a,h,steer,deep,sample))return true
  }
  if(!target){
   if(!cover||c.arms.style!==1)return false
   if(!old&&value[0]<-.18&&coin(c,p.t)>.1){
    h.leave=true
    a.behavior='Leaving empty cover'
    a.rest=false;a.thrust=.91
    return true
   }
   h.kind=0
   a.behavior='Watching cover';a.rest=true;a.thrust*=.09;a.dive*=.15
   return true
  }
  if(!old&&d>42){
   if(!projected||c.arms.style!==0&&c.arms.style!==3)return false
   const [f,s,z]=projected.aim,u=Math.cos(c.a),v=Math.sin(c.a)
   steer(c,a,u*f-v*s,v*f+u*s,z,.85,.96)
   projected.used=true;a.cost+=.014
   a.behavior=projected.h?'Cutting across':'Tracking directly'
   return true
  }
  let kind=old?.kind
  if(kind==null){
   const sample=coin(c,p.t)
   const wait=value[0]-(cover ? .15:.32)
   const lead=speed?value[2]-.03+(projected?clamp((projected.direct-projected.miss)/5, .55):0):-Infinity
   kind=sample<.08?(speed&&sample<.04?2:1):wait>Math.max(value[1],lead)?0:lead>value[1]?2:1
  }
  h.kind=kind
  if(kind===0){
   a.behavior='Holding back';a.thrust*=.12;a.dive*=.3
   return true
  }
  const v=speed||[0,0,0],f=aimFeatures(v)
  const horizon=kind===2?projected?.h??3:0
  if(projected&&kind===2)projected.used=true
  const correction=m.w.aim.map(row=>speed?clamp(dot(row,f))*10:0)
  const [forward,side,down]=target,velocity=projected?.next??v
  const dx=forward+horizon*velocity[0],dy=side+horizon*velocity[1]+correction[0]
  const u=Math.cos(c.a),s=Math.sin(c.a)
  h.aim=f;h.correction=correction
  a.behavior=kind===2?'Leading prey':'Direct burst'
  steer(c,a,u*dx-s*dy,s*dx+u*dy,down+horizon*velocity[2]+correction[1],.72+.23*c.arms.power,1)
  a.stride=1+c.arms.power*(c.arms.style ? .85:.48)
  a.cost+=.032*c.arms.power
  return true
 }
 function update(row,x,error,rate){
  const step=rate*error/Math.max(1,dot(x,x))
  for(let i=0;i<x.length;i++)row[i]=clamp(row[i]+step*x[i])
 }
 function train(p,c,e,outcome,error){
  const m=c.hunt90,mode=p.hunt90.mode
  const cost=e.cost/Math.max(1,e.steps)
  const reward=clamp(({landed:1,defended:-.35,missed:-.22,lost:-.12,found:.55,empty:-.3,held:-.08})[outcome]-cost)
  if(p.reinforce&&!p.frozen&&mode!=='fixed'&&(mode!=='success'||outcome==='landed'||outcome==='found')){
   // Negative control breaks the link to the action and reflects motor
   // error signs independently of the swimmer's motion.
   const shuffle=mode==='shuffled',r=coin(c,p.t+7843)
   const row=m.w.value[shuffle?(e.kind+1+Math.floor(2*r))%3:e.kind]
   // A private bias neuron estimates recent returns from committed bursts.
   // Score against its previous prediction before it sees this outcome.
   // Empty cover has a different timescale and keeps its own absolute score.
   let target=reward
   if(e.kind>0&&mode==='learn'){
    const baseline=m.w.baseline??0
    target=clamp(reward-baseline)
    m.w.baseline=baseline+.5*(reward-baseline)
   }
   update(row,e.x,target-dot(row,e.x),.34)
   p.hunt90.counts.trained++;m.updates++
   if(error){
    for(let j=0;j<2;j++)update(m.w.aim[j],e.aim,clamp(error[j]/10)*(shuffle&&coin(c,p.t+920+j)<.5?-1:1),.32)
    p.hunt90.counts.aims++;m.aims++
   }
  }
  if(c.patient&&e.kind>0)search.strike(c,outcome)
  record(p,c,e,outcome,reward,error)
  m.pending=null
 }
 function finish(p,c,a){
  forecast.commit(p,c,a)
  const m=c.hunt90
  if(!m)return
  if(!p.memory){if(m.pending||m.eye||m.updates){interrupt(p,c,'interrupted');hatch(c)}return}
  if(!available(p,c))return
  const n=p.hunt90.counts,h=a.hunt90,old=m.pending
  if(a.dead){interrupt(p,c,'died');return}
  if(!h){
   if(a.catch90)n[a.catch90==='landed'?'incidental':'blocked']++
   interrupt(p,c,'interrupted')
   return
  }
  n.ready++
  if(h.target){n.seen++;if(!m.eye)n.encounters++}
  // A contact is resolved after defense, removal and digestion. Skipped
  // contacts receive no success or motor signal.
  if(a.victim||a.prey100!=null){
   if(old?.kind>0&&h.speed&&a.catch90){
    const outcome=a.catch90
    n[outcome]++
    if(outcome==='defended'&&p.pain.mode!=='silent')old.cost+=c.pain.levels[0]*.36
    train(p,c,old,outcome,null)
   }else{
    if(old)interrupt(p,c,a.contested90?'rival':h.speed?'interrupted':'switched')
    if(a.catch90)n[a.catch90==='landed'?'incidental':'blocked']++
   }
   m.eye=null
   return
  }
  if(old?.kind>0&&!h.speed){
   if(h.target)interrupt(p,c,'switched')
   else{n.lost++;train(p,c,old,'lost',null)}
  }else if(old?.kind>0&&old.steps>=burst){
   n.missed++
   // The tracked prey is still visible. Its lateral and vertical miss
   // in the hunter's current frame correct a future intercept.
   train(p,c,old,'missed',[h.target[1],h.target[2]])
  }else if(old?.kind===0&&(old.visible||h.target||!h.cover||old.steps>=patience)){
   if(old.visible){n.held++;train(p,c,old,'held',null)}
   else if(h.target){n.found++;train(p,c,old,'found',null)}
   else if(!h.cover)interrupt(p,c,'interrupted')
   else{n.empty++;train(p,c,old,'empty',null)}
  }
  if(h.leave)n.departures++
  if(h.kind!=null&&!old){
   m.pending={kind:h.kind,cover:h.cover,visible:!!h.target,x:h.x,aim:h.aim??null,steps:0,cost:0}
   if(h.kind===0)n.waits++
   else{if(c.patient)c.patient.bursts++;n.launched++;if(h.kind===2)n.leads++;if(h.cover)n.fromCover++}
  }
  const e=m.pending
  if(e){
   // Later sightings supply motion even when the first view had none.
   if(e.steps&&e.aim&&h.aim)for(let j=0;j<e.aim.length;j++)e.aim[j]+=.45*(h.aim[j]-e.aim[j])
   e.steps++
   e.cost+=.05*Math.abs(a.thrust)+.035*Math.abs(a.dive)+.03*Math.abs(a.turn)+.12*c.body.breath+.15*(a.hurt?.severity||0)
   for(let j=0;j<e.x.length;j++)e.x[j]+=.18*(h.x[j]-e.x[j])
  }
  // Account for the fish's own motion with the existing optical and
  // vestibular estimate. No true displacement is supplied.
  if(h.target){
   const yaw=a.motionCue?.yaw??c.yawRate??0
   const expected=rotate(h.target,yaw),eye=a.motionCue?c.hydro?.eye:null
   expected[0]-=eye?.forward??0;expected[1]-=eye?.side??0;expected[2]-=eye?.down??0
   m.eye={expected,speed:rotate(h.speed||[0,0,0],yaw)}
  }else m.eye=null
 }
 return {forecast,displayLog:recent,names,modes,burst,patience,enable,hatch,sight,plan,finish,interrupt,values,aimFeatures,blank,
  events:p=>recent.get(p)||[]}
})()
if(typeof module!=='undefined')module.exports=Hunt
