'use strict'

// The environment owns the calendar. The learner receives current observations only.
const Dreaming=(()=>{
 const S=typeof module==='undefined'?Skepticism:require('./skepticism')
 const C=typeof module==='undefined'?Calibration:require('./calibration')
 const M=typeof module==='undefined'?MetaClock:require('./metaclock')
 const cap=(x,a=0,b=1)=>Math.min(b,Math.max(a,x))
 const names=['No replay','Generated replay','Dream replay']
 const variants=['Earlier','Later','Weak cue','Absent','Hunter']
 const windowTicks=1200,minSamples=48
 function draw(r){
  r.seed=(Math.imul(r.seed,1664525)+1013904223)>>>0
  return r.seed/4294967296
 }
 function tide(seed,law='seasons'){
  const w={seed:2166136261,law,t:0,cycle:0,start:0}
  for(const ch of seed)w.seed=Math.imul(w.seed^ch.charCodeAt(0),16777619)
  setCycle(w)
  return w
 }
 function setCycle(w){
  if(w.law==='shift'||w.law==='steady'){
   w.period=400;w.open=300
   w.lead=w.law==='shift'&&Math.floor(w.cycle/6)%2?265:120
   w.missing=w.raid=false
   return
  }
  // Change the interval in blocks so there is some structure to discover.
  if(w.cycle%4===0){
   w.period=w.law==='regular'?400:[300,360,440,520,600][Math.floor(draw(w)*5)]
   w.lead=88+Math.floor(draw(w)*9)*8
  }
  const regular=w.law==='regular'
  w.open=w.period-100
  w.missing=!regular&&w.cycle>0&&(w.cycle%9===6||draw(w)<.08)
  w.cue=!regular&&(!w.cycle||draw(w)>.16)
  w.strength=.48+.52*draw(w)
  w.raid=!regular&&w.cycle>0&&draw(w)<.42
 }
 function advance(w){
  if(++w.t-w.start>=w.period){
   w.start=w.t;w.cycle++;setCycle(w)
  }
 }
 function weather(w){
  const d=w.t-w.start-w.open
  if(w.law==='shift'||w.law==='steady'){
   return {on:d>=0&&d<65,cue:d>=-w.lead&&d<65-w.lead ? .9:0,hazard:false,west:1}
  }
  return {on:!w.missing&&d>=0&&d<65,
   cue:w.cue&&Math.abs(d+w.lead-28)<36?w.strength:0,
   hazard:w.raid&&d>=24&&d<76,
   west:w.law!=='regular'&&w.t%730>=535 ? .48:1}
 }
 function inherit(c,seed,parent){
  const rng={seed:(seed^Math.imul(c.id,0x345acb17))>>>0}
  // Lifetime, dropout, shrinkage, pruning, plasticity, caution, rehearsal.
  const old=parent?.g.reg
  c.g.reg=Array.from({length:7},(_,i)=>old?cap(old[i]+.18*(draw(rng)-draw(rng))):draw(rng))
  const m=c.mind
  m.w=Array(12).fill(0)
  reset(m);m.dreams=0;m.residual=.16
  m.replayRng={seed:rng.seed};m.ruleRng={seed:m.seed};m.maskRng={seed:(rng.seed^0x6c6543ab)>>>0}
  if(parent?.mind.cal)m.cal=C.create()
  if(parent?.mind.plan)m.plan=true
  if(parent?.mind.reason)S.inherit(c,parent.mind.reason.mode,seed,parent)
  m.lastBloom=-1;m.choice=0
 }
 const span=c=>Math.round(480+1920*c.g.reg[0])
 function features(c,sky,sun){
  const m=c.mind
  if(sky.on)m.lastBloom=c.age
  return M.features(c,sky.on).concat(sky.cue,+sky.hazard,m.lastBloom<0?1:cap((c.age-m.lastBloom)/600),sun)
 }
 function neural(rule,x,c){
  // Shrink toward the base rate in proportion to past forecast errors.
  const trust=1-cap(c.mind.residual*2)*c.g.reg[5]
  return .16+trust*(M.predict(rule.w,x)-.16)
 }
 function predict(rule,x,c){
  const raw=neural(rule,x,c)
  return rule.cal?C.estimate(rule.cal,x,raw).value:raw
 }
 function learn(rule,x,label,g,strength=1){
  let norm=0
  for(const v of x)norm+=v*v
  const step=cap((label-M.predict(rule.w,x))*rule.rate/norm,-.04-.36*g[4],.04+.36*g[4])
  const fade=(rule.fade+.005*g[2])*strength
  for(let i=0;i<x.length;i++){
   const v=cap((1-fade)*rule.w[i]+strength*step*x[i],-2,2)
   rule.w[i]=Math.abs(v)<g[3]*.002*strength?0:v
  }
 }
 function begin(c){
  const m=c.mind
  m.choice++
  m.trial={id:m.choice,since:c.age,w:m.w.slice(),rate:cap(m.rate*2**(2*draw(m.ruleRng)-1),.01,.85),
   fade:cap(m.fade*2**(2*draw(m.ruleRng)-1),.0001,.12),base:0,score:0,n:0,positive:0}
 }
 // Shift the observed outcome along a remembered sequence. Never interpolate
 // missing observations across a sleep gap, or consult the world calendar.
 function imagine(list,i,k){
  const e=list[i],x=e.x.slice()
  let label=e.label
  if(k<2){
   const other=list[i+(k===0?4:-4)]
   if(other&&Math.abs(other.t-e.t)===32)label=other.label
   else k=2
  }
  if(k===2)x[8]*=.2
  if(k===3)label=0
  if(k===4){x[9]=1;label=0}
  return {x,label,k}
 }
 // Twelve competing neurons reconstruct the 12 inputs. Recurrent
 // synapses learn transitions between successive waking forecasts.
 const units=12,zeros=()=>Array(units).fill(0)
 const displays=new WeakMap() // Last generated strip, observer only.
 function reset(m){
  m.dream={input:[],link:[],outcome:zeros(),bias:zeros()}
  m.activeDream=-1
  displays.delete(m)
 }
 function encode(m,x,label){
  const w=m.dream
  let best=Infinity,i=-1
  for(let j=0;j<w.input.length;j++){
   let d=0
   for(let k=1;k<x.length;k++)d+=(x[k]-w.input[j][k])**2
   if(d<best){best=d;i=j}
  }
  if(best>.38&&w.input.length<units){
   i=w.input.length
   w.input.push(x.slice());w.link.push(zeros())
  }
  const rate=Math.max(.08,1/(1+w.bias[i]))
  for(let j=1;j<x.length;j++)w.input[i][j]+=rate*(x[j]-w.input[i][j])
  w.outcome[i]+=rate*(label-w.outcome[i])
  w.bias[i]++
  if(m.activeDream>=0)w.link[m.activeDream][i]++
  m.activeDream=i
 }
 const mass=row=>row.reduce((n,v)=>n+v,0)
 function sample(row,r){
  let q=draw(r)*mass(row)
  for(let i=0;i<row.length;i++)if((q-=row[i])<0)return i
  return row.lastIndexOf(Math.max(...row))
 }
 function generate(w,r){
  const out=[]
  if(!w.input.length||mass(w.bias)<.01)return out
  let i=sample(w.bias,r)
  for(let t=0;t<16;t++){
   out.push({x:w.input[i].slice(),label:+(draw(r)<w.outcome[i]),t:t*M.interval})
   // Restart at an active unit if this state has no learned successor.
   i=sample(mass(w.link[i])>.01?w.link[i]:w.bias,r)
  }
  return out
 }
 function replay(c,kind){
  if(!kind)return 0
  const m=c.mind,r=m.replayRng,list=generate(m.dream,r)
  if(!list.length)return 0
  const variant=Math.floor(draw(r)*variants.length)
  const trace=[]
  for(let i=0;i<list.length;i++){
   const e=list[i],sample=kind===2?imagine(list,i,variant):{...e,k:-1}
   learn(m.trial,sample.x,sample.label,c.g.reg,.12+.58*c.g.reg[6])
   trace.push({t:e.t,real:e.label,imagined:sample.label,cue:sample.x[8],k:sample.k})
  }
  displays.set(m,trace);m.dreams++
  return list.length*(kind===2 ? .014:.009)
 }
 function decide(c){
  const m=c.mind,r=m.trial
  const baseline=r.n?r.base/r.n:null,proposal=r.n?r.score/r.n:null
  const enough=r.n>=minSamples&&r.positive>0
  const accepted=enough&&proposal+.001<baseline
  m.last={baseline,proposal,accepted,enough,count:r.n,rate:r.rate,fade:r.fade,age:c.age}
  m.attempts++
  if(accepted){m.kept++;m.w=r.w;m.rate=r.rate;m.fade=r.fade}
  m.trial=null
 }
 function update(c,sky,sun,kind,wasAsleep){
  const m=c.mind
  let fee=m.reason?S.fee:0
  if(c.asleep)m.activeDream=-1
  if(c.asleep&&!wasAsleep&&mass(m.dream.bias)>=11){
   if(!m.trial){begin(c);fee+=.14}
   fee+=replay(c,kind)
  }
  const r=m.trial
  if(r)fee+=.0015
  m.spent+=fee
  if(c.age%M.interval)return fee
  // Inherited retention sets a time constant, with no timestamped list.
  const fade=Math.exp(-M.interval/span(c))
  for(let i=0;i<m.dream.input.length;i++){
   m.dream.bias[i]*=fade
   const row=m.dream.link[i]
   for(let j=0;j<row.length;j++)row[j]*=fade
  }
  const old=m.pending.length===M.horizon/M.interval?m.pending.shift():null
  if(old&&!c.asleep){
   const label=+(sky.on&&!sky.hazard)
   const loss=(old.value-label)**2
   const issued=old.reason?.value??old.blend?.value??old.value
   if(old.reason)S.confirm(m.reason,old.reason,label,c.age)
   m.error+=(issued-label)**2;m.n++;m.residual+=.06*(loss-m.residual)
   if(old.blend)C.confirm(m.cal,old.blend,label)
   encode(m,old.x,label)
   // Only predictions issued by this specific candidate can qualify.
   const paired=r&&old.id===r.id
   if(paired){
    r.base+=loss;r.score+=(old.alternative-label)**2;r.n++;r.positive+=label
   }
   const masked=old.x.map((v,i)=>i&&draw(m.maskRng)<.24*c.g.reg[1]?0:v)
   learn(m,masked,label,c.g.reg)
   if(r)learn(r,masked,label,c.g.reg)
  }
  if(r&&((c.age-r.since>=windowTicks&&r.n>=minSamples&&r.positive)||c.age-r.since>=2400))decide(c)
  if(!old)m.activeDream=-1
  let ticket=null
  if(!c.asleep){
   const x=features(c,sky,sun)
   ticket={x,value:neural(m,x,c)}
   if(m.cal)ticket.blend=C.estimate(m.cal,x,ticket.value)
   m.forecast=ticket.blend?.value??ticket.value
   if(m.reason){
    S.observe(m.reason,c.age,sky.cue>0,sky.on)
    ticket.reason=S.issue(m.reason,c.age,m.forecast)
    m.forecast=ticket.reason.value
   }
   if(m.trial){ticket.id=m.trial.id;ticket.alternative=predict(m.trial,x,c)}
  }
  m.pending.push(ticket)
  return fee
 }
 function calibrate(p,plan=false){
  for(const c of p.cells){c.mind.cal=C.create();c.mind.plan=plan}
  return p
 }
 return {displayLog:displays,units,reset,encode,generate,strip:m=>displays.get(m),meanTraits:S.mean,calibrate,tide,advance,weather,inherit,span,update,features,predict,names,variants,windowTicks,minSamples,imagine}
})()
if(typeof module!=='undefined')module.exports=Dreaming
