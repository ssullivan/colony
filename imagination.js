'use strict'

// Direct forecasts of future sensations under a short motor intervention.
// No simulated branch, world coordinate or survival label enters the learner.
const Imagination=(()=>{
 const travel=typeof module==='undefined'?(typeof Wayfinding==='undefined'?null:Wayfinding):require('./wayfinding')
 const personalModel=typeof module==='undefined'?(typeof Personal==='undefined'?null:Personal):require('./personal')
 const reliability=typeof module==='undefined'?Foresight:require('./foresight')
 const silt=typeof module==='undefined'?Silt:require('./silt')
 const moves=['Continue','Ease off','Rise'],senses=['Hunger','Gill effort','Distress','Nausea','Danger']
 const modes={full:'Three horizons',short:'Eight ticks',watch:'Predict only'}
 const horizons=[8,40,120],duration=horizons[0],width=12
 const clip=(x,lo=0,hi=1)=>Math.max(lo,Math.min(hi,x))
 const next=x=>(Math.imul(x,1664525)+1013904223)>>>0
 const blank=()=>[0,0,0]
 function reset(m){
  delete m.skinDelta;delete m.avoid;delete m.journey;delete m.reefMap;delete m.scout;delete m.visibility
  m.weights=Array(540).fill(0)
  m.queue=[];m.active=m.last=null;m.samples=blank();m.tries=blank()
 }
 function hatch(p,c,parent){
  let bits=(p.imagination.seed^Math.imul(c.id,0xa93b2f73))>>>0
  const draw=()=>((bits=next(bits))/4294967296)
  // Urgency, patience and learning rate are inherited. Predictions are not.
  const genes=Array.from({length:3},(_,i)=>parent?clip(parent.imagine.genes[i]+.12*(draw()-draw())):draw())
  const m=c.imagine={genes,bits,previous:c.body.breath}
  reset(m)
  if(p.silt)silt.extend(m)
  if(p.foresight)reliability.reset(m)
 }
 function enable(w,mode='full'){
  if(!Object.hasOwn(modes,mode))throw Error('Unknown imagination mode')
  for(const p of w.basins){
   if(p.imagination)continue
   if(!p.relearning)throw Error('Imagination needs a combined reef')
   p.imagination={mode,since:p.t,seed:(p.state^0x84c2d11b)>>>0,tries:blank(),onsets:0,
    interrupted:0,complete:0,scored:blank(),error:blank(),hold:blank(),asleep:blank()}
   for(const c of p.cells)hatch(p,c)
  }
  return w
 }
 function feel(c,a){
  const b=c.body
  return [b.hunger,b.breath,b.distress,c.gut.nausea,+a.integration.sky.hazard]
 }
 // These inputs stay in the animal's frame. Use executed motor intentions
 // before intervention, pressure receptors and a short respiratory trace.
 function input(c,a,now){
  const b=c.body
  return [1,...now.slice(0,4),b.pressure,b.change,clip(12*(b.breath-c.imagine.previous),-1,1),
   c.gut.full,a.thrust,a.dive,a.grit??clip(a.inputs[0]+a.inputs[2])]
 }
 function offset(arm,h,i){return ((arm*3+h)*5+i)*width}
 function forecast(m,x,now,arm){
  return horizons.map((_,h)=>now.map((base,i)=>{
   const start=offset(arm,h,i)
   let sum=0
   for(let j=0;j<width;j++)sum+=m.weights[start+j]*x[j]
   return clip(base+sum)
  }))
 }
 function burden(m,y){
  const [h,b,d,n,r]=y
  return .24*h+(.23+.22*m.genes[0])*b+.75*d+.26*n+.52*r
 }
 function cost(m,series,mode){
  if(mode==='short')return burden(m,series[0])
  const far=.1+.25*m.genes[1]
  return (.55-far)*burden(m,series[0])+.45*burden(m,series[1])+far*burden(m,series[2])
 }
 function rank(scores,policy){
  let best=0
  for(let i=1;i<3;i++)if(scores[i]+.006<scores[best])best=i
  if(scores.length===4&&policy==='learn'&&scores[3]+.006<scores[best])best=3
  return best
 }
 function preview(c,a,mode,policy,control){
  const m=c.imagine,now=feel(c,a),x=input(c,a,now)
  const raw=moves.map((_,arm)=>forecast(m,x,now,arm))
  if(a.grit)raw.push(forecast(m,x,now,3))
  const blend=control?reliability.predict(m,now,raw):null
  const predictions=blend?.used??raw
  const horizon=control==='near'?'short':mode
  const scores=predictions.map(y=>cost(m,y,horizon))
  if(blend)blend.rawBest=rank(raw.map(y=>cost(m,y,horizon)),policy)
  // Keep the existing stroke on close calls. A private stream supplies
  // exploration. Inspection computes the draw without consuming it.
  const best=rank(scores,policy)
  const draw=next(m.bits)/4294967296
  const explore=mode!=='watch'&&draw<.18
  let arm=mode==='watch'?0:explore?Math.floor(draw*3/.18):best
  // A second draw, independent of exploration among ordinary strokes.
  // During early encounters try the unfamiliar action more often.
  let probe=false
  if(a.grit&&mode!=='watch'){
   const chance=m.tries[3]<3?.45:.14
   probe=next(next(m.bits))/4294967296<chance
   if(probe)arm=3
  }
  const q={arm,best,now,x,predictions,scores,explore:explore||probe}
  if(blend)q.blend={raw,trends:blend.trends,mix:blend.mix,rawBest:blend.rawBest}
  return q
 }
 function reason(c,a){
  if(a.integration.next.asleep)return 'sleep'
  if(a.integration.sky.hazard||a.evade||a.relay)return 'danger'
  if(c.body.distress>.35||a.surfacing)return 'respiratory reflex'
  if(a.rest||a.victim)return 'rest or capture'
  return ''
 }
 function rising(c){
  const b=c.body.breath
  return b>=.08&&b-c.imagine.previous>=.004
 }
 function plan(p,c,a,record=false){
  if(!p.memory||!p.forecast||!p.reinforce)return
  if(p.foresight)a.felt=feel(c,a)
  const m=c.imagine,stop=reason(c,a)
  if(stop){
   if(m.active)a.interrupt=stop
   return
  }
  if(p.imagination.travel)travel.observe(p,c,a)
  let arm=m.active?.arm
  if(p.silt&&p.silt.mode!=='locked'&&!(p.predation&&c.hunter))a.grit=silt.sense(p,c)
  if(arm==null){
   const onset=rising(c)
   if(!onset&&((c.body.breath<.22&&!a.grit)||p.t-(m.last?.start??-100)<16)){
    // The existing Continue head can price effort for each proposed
    // thrust. It has no direction input and cannot distinguish equal drives.
    if(p.imagination.travel)travel.plan(p,c,a,record,thrust=>{
     const now=feel(c,a),x=input(c,{...a,thrust},now)
     return cost(m,forecast(m,x,now,0),p.imagination.mode)
    })
    return
   }
   const q=preview(c,a,p.imagination.mode,p.silt?.mode,p.foresight?.mode)
   if(p.personal)personalModel.propose(p,c,a,q)
   // A one-shot override is set only by the observer in detached copies.
   arm=m.override!=null&&m.override<q.predictions.length?m.override:q.arm
   a.imaging={...q,grit:a.grit||0,arm,intended:q.arm,onset,start:p.t}
  }
  a.maneuver=arm
  if(arm===3){a.thrust*=.52;a.dive=Math.min(1,a.dive+.18)}
  if(arm===1)a.thrust*=.35
  if(arm===2)a.dive=Math.max(-1,a.dive-.75)
 }
 // Score the archived prediction, then fit the current weights. Other
 // experiences may have matured since this forecast was made.
 function train(m,r,h,y,scale=1){
  const {arm,x,now}=r
  const rate=scale*(.11+.24*m.genes[2])/(.25+x.reduce((n,v)=>n+v*v,0))
  for(let i=0;i<5;i++){
   const start=offset(arm,h,i)
   let delta=y[i]-now[i]
   for(let j=0;j<width;j++)delta-=m.weights[start+j]*x[j]
   for(let j=0;j<width;j++)m.weights[start+j]=clip(m.weights[start+j]+rate*delta*x[j],-1,1)
  }
 }
 function learn(p,m,r,h,y){
  const old=r.predicted[h],sys=p.imagination
  for(let i=0;i<5;i++){
   sys.error[h]+=(old[i]-y[i])**2/5
   sys.hold[h]+=(r.now[i]-y[i])**2/5
  }
  sys.scored[h]++
  if(p.foresight)reliability.score(p.foresight,m,r,h,y,p.frozen)
  if(!p.frozen){train(m,r,h,y);m.samples[h]++}
 }
 // Called once after movement and captures, for living animals only.
 function finish(p,c,a){
  const m=c.imagine,sys=p.imagination
  if(a.journey||a.surface||m.reefMap||m.scout||a.visibility||m.visibility)travel.finish(p,c,a)
  m.previous=a.breath
  m.hazard=+a.integration.sky.hazard
  if(!p.memory||!p.forecast||!p.reinforce){
   if(!p.memory&&(m.last||m.trust?.smooth)){
    reset(m)
    if(p.silt)silt.extend(m)
    if(p.foresight)reliability.reset(m)
   }
   if(m.trust)m.trust.smooth=null
   m.active=null;m.queue.length=0
   return
  }
  if(p.foresight)reliability.finish(p,m,a,train)
  if(a.interrupt){
   m.last.stop=a.interrupt;m.active=null;sys.interrupted++
  }
  if(a.imaging){
   const q=m.last=a.imaging
   if(q.grit){p.silt.offered++;if(q.arm===3&&!q.explore)p.silt.preferred++}
   delete m.override
   m.bits=q.grit?next(next(m.bits)):next(m.bits)
   m.active={arm:q.arm,start:q.start,x:q.x,now:q.now,predicted:q.predictions[q.arm]}
   if(p.foresight)reliability.archive(q,m.active)
   m.tries[q.arm]++;sys.tries[q.arm]=(sys.tries[q.arm]||0)+1
   if(q.onset)sys.onsets++
  }
  if(m.active&&p.t-m.active.start+1===duration){
   m.queue.push(m.active)
   m.active=null
   sys.complete++
  }
  for(let i=m.queue.length-1;i>=0;i--){
   const r=m.queue[i],age=p.t-r.start+1
   const h=horizons.indexOf(age)
   if(h>=0){
    if(a.integration.next.asleep)sys.asleep[h]++
    else learn(p,m,r,h,feel(c,a))
   }
   if(age>=horizons[2])m.queue.splice(i,1)
  }
 }
 return {moves,modes,senses,horizons,duration,hatch,enable,feel,input,forecast,burden,cost,preview,reason,rising,plan,finish}
})()
if(typeof module!=='undefined')module.exports=Imagination
