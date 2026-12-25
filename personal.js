'use strict'

// Eight strokes ahead. A changing sensory trend is shared by all moves.
// Each animal learns the residual and a smaller action-specific correction.
// Inspection, ranking and credit assignment never run a second world.
const Personal=(()=>{
 const S=typeof module==='undefined'?Silt:require('./silt')
 const modes={watch:'Forecast only',plan:'Use forecasts',shuffle:'Shuffled alternatives'}
 const moves=['Continue','Ease off','Rise','Sweep','Ordinary swim']
 const labels=['Hunger','Gill effort','Distress','Nausea','Danger','Skin','Pressure','Grains','Fullness','Relief']
 const delay=8,n=labels.length,width=22,small=6
 const zero=k=>Array(k).fill(0)
 const bound=(x,lo=0)=>Math.max(lo,Math.min(1,x))
 function hatch(c,style='adaptive'){
  // Learning rate and respiratory preference are inherited via the
  // existing imagination genome. No parent's experience is copied.
  c.personal={style,previous:null,fade:[1,1,1],common:zero(n*width),local:zero(n*4*small),fit:zero(n*2),loss:zero(n),
   tries:zero(5),samples:0,smooth:null,queue:[],history:[],worst:null,chosen:0,changed:0,
   taste:{w:zero(12),samples:0,loss:0}}
 }
 function enable(w,mode='watch',style='adaptive'){
  if(!Object.hasOwn(modes,mode))throw Error('Unknown personal forecast mode')
  for(const p of w.basins){
   if(!p.pain||!p.foresight)throw Error('Start with a combined body map')
   if(p.personal)continue
   p.personal={mode,style,since:p.t,issued:0,observed:0,interrupted:0,lost:0,slept:0,cleared:0}
   for(const c of p.cells)hatch(c,style)
  }
  return w
 }
 function feel(p,c,a){
  const b=c.body,g=c.gut,v=a.hurt?.levels
  return [b.hunger,b.breath,b.distress,g.nausea,+a.integration.sky.hazard,
   v?Math.max(...v.slice(0,6)):0,b.pressure,S.sense(p,c),g.full,g.relief]
 }
 function scene(p,c,a){
  const m=c.personal,now=feel(p,c,a)
  const trend=now.map((v,i)=>i===4?0:bound(v+1.25*(v-(m.smooth?.[i]??v))))
  const food=a.targets?.find(o=>!o.route&&!o.cue)
  const tree=a.view?.[0],contrast=tree?1/(1+Math.hypot(tree.front,tree.side)/42):0
  const x=[1,...now,c.body.change,a.turn,a.thrust,a.dive,c.pitch,contrast,
   food?.strength||0,food?.taste||0,a.warning?.peak||0,
   a.fan?.time[0]||0,a.fan?.time[1]||0]
  const z=[1,c.body.change,a.thrust,a.dive,now[7],now[1]]
  // Use persistence for intermittent signals. Slowly changing body
  // readings follow their trend. Fading reactions use only ratios this
  // animal has actually experienced between consecutive observations.
  const anchor=m.style==='trend'?trend:now.slice()
  if(m.style!=='trend'){
   for(const i of [0,1,2,6])anchor[i]=now[i]+.86*(trend[i]-now[i])
   for(const [j,i] of [3,5,9].entries())anchor[i]=now[i]*m.fade[j]**delay
  }
  return {now,trend,anchor,x,z}
 }
 function dot(w,k,x){
  let v=0
  for(let i=0;i<x.length;i++)v+=x[i]*w[k+i]
  return v
 }
 function predict(m,s,arm){
  const {anchor,x,z}=s
  const raw=zero(n),value=zero(n),error=zero(n)
  for(let i=0;i<n;i++){
   const common=dot(m.common,i*width,x)
   const correction=arm<4?dot(m.local,(arm*n+i)*small,z):0
   raw[i]=common+correction
   const trust=bound(m.fit[2*i]/(.003+m.fit[2*i+1]))
   value[i]=bound(anchor[i]+trust*raw[i])
   // Smoothed historical RMS error plus a penalty for untried moves.
   error[i]=Math.sqrt(m.loss[i]+.0025/(1+m.tries[arm]))
  }
  return {arm,raw,value,error}
 }
 function cost(c,y){
  return .24*y[0]+(.23+.22*c.imagine.genes[0])*y[1]+.75*y[2]+.26*y[3]+.52*y[4]+.4*y[5]-.08*y[8]-.08*y[9]
 }
 function propose(p,c,a,q){
  const m=c.personal,s=scene(p,c,a)
  const options=q.predictions.map((_,i)=>predict(m,s,i))
  const scores=options.map(o=>cost(c,o.value)+.12*cost(c,o.error.map((e,j)=>j>=8?0:e)))
  const allowed=scores.length===4&&p.silt.mode==='learn'?4:3
  let best=m.style==='trend'?0:q.arm
  for(let i=m.style==='trend'?1:0;i<allowed;i++)if(scores[i]+.006<scores[best])best=i
  const eligible=!q.explore&&p.imagination.mode!=='watch'&&best!==q.arm&&!a.alarm&&!a.contact?.ascent
  const base=q.arm
  if(eligible&&p.personal.mode==='plan')q.arm=best
  if(eligible&&p.personal.mode==='shuffle'){
   // Same opportunity to change, different alternative. Do not advance RNG.
   const bits=Math.imul(c.imagine.bits^0x583502fa,0x9e3779b1)>>>0
   q.arm=(base+1+bits%(allowed-1))%allowed
  }
  a.personal={s,options,scores,best,base,eligible}
 }
 function add(w,k,x,delta){
  for(let j=0;j<x.length;j++)w[k+j]=bound(w[k+j]+delta*x[j],-1)
 }
 function settle(c,m,r,y,frozen){
  const {arm,value,error,raw,s}=r
  const {x,z,trend,anchor}=s
  const d=y.map((v,i)=>v-value[i])
  const miss=Math.sqrt(dot(d,0,d)/n)
  const record={start:r.start,arm,now:s.now,trend,anchor,value,error,y,miss,stop:r.stop,base:r.base,best:r.best}
  if(frozen)return record
  const rate=.15+.35*c.imagine.genes[2]
  const shared=rate/(.3+dot(x,0,x)),local=.55*rate/(.5+dot(z,0,z))
  for(let i=0;i<n;i++){
   // The calibration target uses only the frozen prediction from launch.
   // The gradient is computed at the weights available when the label arrives.
   const target=y[i]-anchor[i]
   m.fit[2*i]=.93*m.fit[2*i]+raw[i]*target
   m.fit[2*i+1]=.93*m.fit[2*i+1]+raw[i]*raw[i]
   m.loss[i]+=(m.samples ? .1 : 1)*(d[i]**2-m.loss[i])
   const k=(arm*n+i)*small
   const residual=target-dot(m.common,i*width,x)-(arm<4?dot(m.local,k,z):0)
   add(m.common,i*width,x,shared*residual)
   if(arm<4)add(m.local,k,z,local*residual)
  }
  m.samples++;m.tries[arm]++
  m.history.unshift(record)
  if(m.history.length>6)m.history.pop()
  if(!m.worst||miss>m.worst.miss)m.worst=record
  return record
 }
 // Once per real decision after all receptors update and before feeding
 // or motion. A stopped maneuver is still an experience. A sleeping
 // interval is missing data. A lost swimmer provides no synthetic target.
 function commit(p,c,a){
  const m=c.personal,sys=p.personal
  if(!p.memory||!p.forecast||!p.reinforce||a.integration.next.asleep){
   sys[a.integration.next.asleep?'slept':'cleared']+=m.queue.length
   m.queue.length=0;m.smooth=null;m.previous=null
   if(!p.memory&&(m.samples||m.taste.samples||m.chosen||m.fade.some(x=>x!==1)))hatch(c,m.style)
   return
  }
  const now=feel(p,c,a)
  for(let i=m.queue.length-1;i>=0;i--){
   const r=m.queue[i]
   r.danger=Math.max(r.danger,now[4])
   if(a.interrupt&&r.arm<4&&!r.stop&&p.t-r.start<delay){
    r.stop=a.interrupt;sys.interrupted++
   }
   if(p.t-r.start<delay)continue
   const y=now.slice()
   y[4]=r.danger
   settle(c,m,r,y,p.frozen)
   m.queue.splice(i,1);sys.observed++
  }
  if(a.personal&&a.imaging){
   const {s,options,base,best}=a.personal,arm=a.imaging.arm
   m.queue.push({...options[arm],s,base,best,start:p.t,danger:0,stop:''})
   m.chosen++;m.changed+=+(arm!==base)
   sys.issued++
  }else if(a.maneuver==null&&c.age%delay===0){
   const s=scene(p,c,a)
   m.queue.push({...predict(m,s,4),s,start:p.t,danger:0,stop:''})
   sys.issued++
  }
  if(!p.frozen&&m.style!=='trend'){
   const signals=[now[3],now[5],now[9]]
   if(m.previous)for(let j=0;j<3;j++){
    const v=m.previous[j]
    if(v>=.08&&signals[j]<=v)m.fade[j]+=.45*(signals[j]/v-m.fade[j])
   }
   m.previous=signals
  }
  if(!m.smooth)m.smooth=now
  else for(let i=0;i<n;i++)m.smooth[i]+=.22*(now[i]-m.smooth[i])
 }
 function lost(p,c){
  p.personal.lost+=c.personal.queue.length
  c.personal.queue.length=0
 }
 // A separate delayed readout predicts signed gut feedback for a
 // swallowed flavor. Archive it on the swimmer's fallible sensory trace.
 const logs=new WeakMap()
 const meals=m=>logs.get(m)||[]
 function meal(c,a,k,r){
  if(k>=3||!r.scent)return
  const m=c.personal.taste
  const prior=bound(a.mouthPrior??r.prediction?.chosen??0,-1)
  const baseline=c.personal.style==='trend'?prior:.6*prior+.4*(m.total||0)/(m.samples+1)
  const x=[1,+(k===0),+(k===1),+(k===2),...r.scent,c.body.pressure,prior,+(a.sample!=null),
   a.sample==null?0:1-.5*a.sample]
  r.personal={x,prior,baseline,value:bound(baseline+dot(m.w,0,x),-1),error:Math.sqrt(m.loss+.25/(1+m.samples))}
 }
 function digest(c,r,share,signal){
  if(!r.personal||share<=0)return
  const m=c.personal.taste,{x,prior,value,error}=r.personal
  const delta=signal-r.personal.baseline-dot(m.w,0,x)
  m.total=(m.total||0)+share*signal
  add(m.w,0,x,.45*delta*share/(.5+dot(x,0,x)))
  m.loss+=(m.samples ? .25 : 1)*share*((signal-value)**2-m.loss)
  m.samples+=share
  logs.set(m,[{kind:r.kind,lag:r.age,share,prior,value,error,signal},...meals(m).slice(0,4)])
 }
 return {displayLog:logs,meals,modes,moves,labels,delay,enable,hatch,scene,feel,predict,propose,cost,settle,commit,lost,meal,digest}
})()
if(typeof module!=='undefined')module.exports=Personal
