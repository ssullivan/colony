'use strict'

// The stomach knows what was swallowed. The learner sees a sequence of
// flavors and later, separate, signed sensations with no source labels.
const Digestion=(()=>{
 const flavor=typeof module==='undefined'?Flavor:require('./flavor')
 const personalModel=typeof module==='undefined'?(typeof Personal==='undefined'?null:Personal):require('./personal')
 const fanout=typeof module==='undefined'?(typeof Fanout==='undefined'?null:Fanout):require('./fanout')
 const tasting=typeof module==='undefined'?(typeof Tasting==='undefined'?null:Tasting):require('./tasting')
 const column=typeof module==='undefined'?Column:require('./column')
 const plumes=typeof module==='undefined'?(typeof Plumes==='undefined'?null:Plumes):require('./plumes')
 const relearning=typeof module==='undefined'?(typeof Relearning==='undefined'?null:Relearning):require('./relearning')
 const pleasure=typeof module==='undefined'?(typeof Pleasure==='undefined'?null:Pleasure):require('./pleasure')
 const names=['Plankton','Amber','Pearl','Vent food','Prey','Kelp bud']
 const policies={trace:'Learned delay',latest:'Newest bite',fifo:'Oldest bite',none:'No credit'}
 const capacity=4,absorption=12,lifetime=128
 const clamp=x=>Math.max(0,Math.min(1,x))
 const band=pressure=>Math.min(3,Math.floor(4*pressure))
 const next=s=>(Math.imul(1664525,s)+1013904223)>>>0
 const reactions=new WeakMap() // Read-only observer display, excluded from saves.
 const history=m=>reactions.get(m)||[]
 function empty(m){
  if(m.flex)relearning.clear(m.flex)
  if(m.odor)m.odor=plumes.weights()
  m.traces=[];reactions.delete(m);m.delay=m.genes[0];m.samples=0;m.isolated=0
  m.flavor=flavor.weights(5)
  m.advisers=[0,0,0]
 }
 function hatch(p,c,parent){
  let state=(p.digestion.seed^Math.imul(c.id,0xa37c941b))>>>0
  function draw(){return (state=next(state))/4294967296}
  const gene=(i,min,max)=>{
   const prior=parent?.palate.genes[i]
   return prior==null?min+draw()*(max-min):
    Math.max(min,Math.min(max,prior+.12*(max-min)*(draw()-draw())))
  }
  const m=c.palate={genes:[gene(0,36,88),gene(1,10,26),gene(2,.25,.7)]}
  empty(m)
  const nerves=Array.from({length:24},(_,i)=>{
   const old=parent?.gut.nerves[i]
   return old?[draw()<.04?Math.floor(draw()*3):old[0],Math.max(-1,Math.min(1,old[1]+.1*(draw()-draw())))]:
    [i%3,(draw()-.5)*.5]
  })
  c.gut={state,nerves,packets:[],full:0,nausea:0,relief:0}
 }
 function enable(w,mode='trace'){
  for(const p of w.basins){
   if(p.digestion)continue
   p.digestion={mode,seed:(p.state^0x2dbac9fd)>>>0,since:p.t,bites:0,aversive:0,
    meals:0,overlap:0,matched:0,ambiguous:0,absorbed:0,lag:0,tagged:0}
   for(const c of p.cells)hatch(p,c)
  }
  return w
 }
 function project(c,nerves){
  const g=c.gut,signals=[g.full,g.nausea,g.relief]
  for(let i=0;i<g.nerves.length;i++){
   const [key,w]=g.nerves[i]
   nerves[i]+=w*signals[key]
  }
 }
 // A flavor and a memory of the strategy in use at the time. The animal
 // does not know how good the meal is or when it will start to digest.
 function remember(m,kind,pressure,arm){
  m.traces.push({kind,band:band(pressure),arm,age:0,left:1})
 }
 function advance(m){
  for(const r of m.traces)r.age++
  while(m.traces.length&&m.traces[0].age>lifetime)m.traces.shift()
  for(let j=0;j<m.flavor.length;j++){
   const row=m.flavor[j]
   for(let i=0;i<row.length;i++)row[i]*=j?.998:.996
  }
  for(let i=0;i<3;i++)m.advisers[i]*=.997
 }
 function familiar(p,c,kind,sense){
  if(!p.memory||!p.reinforce)return 0
  const m=c.palate
  const general=flavor.read(m.flavor,kind)
  const local=flavor.read(m.flavor,kind,1+band(c.body.pressure))
  const weight=p.context?Math.abs(local)*(c.strategy?.trust??.85):0
  const prior=general+weight*(local-general)
  return p.context&&p.plumes&&plumes.paired(p)?plumes.recall(c,kind,prior,sense,p.plumes.mode!=='recall'):prior
 }
 function estimate(p,c,kind,sense){
  const slow=familiar(p,c,kind,sense)
  if(!p.relearning||kind>=3||!p.memory||!p.reinforce||!p.context||!plumes.paired(p))return slow
  return relearning.predict(c.palate.flex,sense??c.nose.sense,kind,slow,p.relearning.mode).chosen
 }
 function assign(m,policy){
  const candidates=m.traces.filter(r=>r.left>.02)
  if(!candidates.length||policy==='none')return []
  if(policy==='ordered'){
   // Spend a whole response on one bite. Earlier bites get a head
   // start, but a very late memory can lose to a better time match.
   const width=Math.max(12,m.genes[1])
   let best=Infinity,winner
   candidates.forEach((r,i)=>{
    const cost=.5*((r.age-m.delay)/width)**2+i
    if(cost<best){best=cost;winner=r}
   })
   return [{r:winner,share:1}]
  }
  if(policy!=='trace')return [{r:policy==='latest'?candidates.at(-1):candidates[0],share:1}]
  const width=6+(m.genes[1]-6)/(1+m.isolated/3)
  const weights=candidates.map(r=>r.left*Math.exp(-.5*((r.age-m.delay)/width)**2))
  const total=weights.reduce((a,b)=>a+b,0)
  return candidates.map((r,i)=>({r,share:weights[i]/total}))
 }
 // Learn the lag on relatively unambiguous experiences, then distribute
 // credit across overlapping memories. Never pass a physical packet here.
 function feel(m,signal,policy,stats,onCredit){
  const shares=assign(m,policy)
  if(!shares.length)return []
  const old=m.delay
  if(policy==='trace'&&shares.length===1||policy==='ordered'&&m.traces.filter(r=>r.left>.02).length===1){
   const age=shares[0].r.age
   if(age>=24){
    m.delay+=(m.isolated ? .3:.65)*(Math.min(106,age)-m.delay)
    m.isolated++
   }
  }
  const credit=[]
  for(const {r,share} of shares){
   const i=r.kind,alpha=m.genes[2]*share
   flavor.train(m.flavor,i,signal,alpha)
   flavor.train(m.flavor,i,signal,alpha,1+r.band)
   if(r.arm!=null)m.advisers[r.arm]+=.45*share*(signal-m.advisers[r.arm])
   if(onCredit)onCredit(r,share)
   if(r.scent)plumes.learn(m,r,share,signal)
   if(r.prediction&&share>=.025){
    relearning.learn(m.flex,r,share,signal)
    if(stats){
     stats.samples+=share;stats.weight+=share*r.prediction.weight
     for(const key of ['fast','slow','chosen'])stats[key]+=share*(signal-r.prediction[key])**2
    }
   }
   r.left=Math.max(0,r.left-share)
   credit.push({kind:i,age:r.age,share,arm:r.arm})
  }
  m.samples++
  reactions.set(m,[{signal,delay:old,credit},...history(m).slice(0,5)])
  return credit
 }
 function swallow(p,c,a,kind,value){
  const g=c.gut
  if(p.fly&&p.memory)c.fly.events[0]=c.age
  const draw=()=>{g.state=next(g.state);return g.state/4294967296}
  const remaining=56+10*(draw()-draw())
  g.packets.push({value,remaining,age:0,steps:0})
  if(!c.plasticMind?.unified&&p.memory&&p.reinforce&&!p.frozen){
   remember(c.palate,kind,c.body.pressure,a.shear.choice?.arm)
   if(a.loopCode)c.palate.traces.at(-1).loopCode=a.loopCode
   if(a.thought?.train){
    const g=c.loop100.gate
    c.palate.traces.at(-1).thinking=g.trace.slice()
    g.trace.fill(0)
   }
   if(a.rival108?.k===0&&a.victim?.hunter)c.palate.traces.at(-1).rival108=a.rival108.x.slice()
   if(a.prey100!=null)c.palate.traces.at(-1).prey100=a.prey100
   if(c.patient&&a.prey100!=null)(typeof module==='undefined'?Patient:require('./patient')).trace(c,c.palate.traces.at(-1))
   if(a.sample!=null)c.palate.traces.at(-1).sample=a.sample
   if(a.odor!=null)c.palate.traces.at(-1).odor=a.odor
   if(p.context&&p.plumes&&plumes.paired(p)&&kind<3){
    const r=c.palate.traces.at(-1)
    r.scent=c.nose.sense.slice()
    if(p.relearning)r.prediction=relearning.predict(c.palate.flex,r.scent,kind,familiar(p,c,kind),p.relearning.mode)
    if(p.personal)personalModel.meal(c,a,kind,r)
    if(p.fly)fanout.archive(p,c,a,kind,r)
   }
  }
  g.full=clamp(g.full+1/capacity)
  // Other systems can learn that food was found. The physical value
  // cannot become an immediate label for a call, a place or an action.
  a.swallowed=true;a.intake=16
  p.digestion.bites++
  if(value<0)p.digestion.aversive++
 }
 function tick(p,c){
  const sys=p.digestion,g=c.gut,m=c.palate
  if(!p.memory){
   if(m.samples||m.traces.length)empty(m)
  }else advance(m)
  g.nausea*=.94;g.relief*=.92
  let onset=0,release=0
  const arrivals=[]
  // Transit integrates the water actually visited, including warm vents.
  // The individual cannot sense the remaining work or its packet timers.
  const speed=.65+.5*clamp((column.temperature(c,p)-5)/19)
  for(let i=g.packets.length-1;i>=0;i--){
   const packet=g.packets[i]
   packet.age++
   if(packet.remaining>0){
    packet.remaining-=speed
    if(packet.remaining>0)continue
    onset+=packet.value;arrivals.push(packet.age)
    sys.lag+=packet.age
   }
   if(p.web)(typeof module==='undefined'?FoodWeb:require('./food-web')).digest(p,c,packet)
   release+=packet.value/absorption
   if(++packet.steps===absorption)g.packets.splice(i,1)
  }
  c.e+=release;sys.absorbed+=release
  if(c.hunter&&(p.life100||p.basin?.id!=null))c.intake100=(c.intake100||0)+release
  g.full=g.packets.length/capacity
  if(!arrivals.length)return
  sys.meals+=arrivals.length
  const signal=Math.round(8*Math.tanh(onset/18))/8
  g.nausea=clamp(g.nausea-Math.min(0,signal))
  g.relief=clamp(g.relief+Math.max(0,signal))
  if(p.fly&&p.memory&&signal<0)c.fly.events[2]=c.age
  if(c.plasticMind?.unified||!signal||!p.memory||!p.reinforce||p.frozen){
   if(signal&&p.pleasure)pleasure.digest(p,c,signal,[])
   return
  }
  const rule=sys.mode==='trace'?p.relearning?.rule??sys.mode:sys.mode
  const places=p.navigation?.outcomes&&p.routes&&c.places?
   (typeof module==='undefined'?Places:require('./places')):null
  const credit=feel(m,signal,rule,p.relearning,p.fly||places||p.life100?(r,share)=>{
   if(p.life100&&(c.diet100||c.loop100))(typeof module==='undefined'?LifeHistory:require('./life-history')).learn(c,r,share,signal)
   if(r.rival108)(typeof module==='undefined'?Rivals:require('./rivals')).digest(p,c,r,share,signal)
   if(c.patient&&r.search104)(typeof module==='undefined'?Patient:require('./patient')).digest(p,c,r,share,signal)
   if(places)places.digest(c.places,r,share,signal)
   if(!p.fly)return
   if(p.personal)personalModel.digest(c,r,share,signal)
   fanout.learn(p,c,r,share,signal)
   if(p.tasting)tasting.learn(p,c,r,share,signal)
  }:null)
  if(p.pleasure)pleasure.digest(p,c,signal,credit)
  // Only observer counters compare the inferred ages with true arrivals.
  if(arrivals.length>1){sys.ambiguous++;return}
  sys.tagged+=credit.filter(r=>r.arm!=null).reduce((n,r)=>n+r.share,0)
  if(m.traces.length>1){
   sys.overlap++
   sys.matched+=credit.find(r=>r.age===arrivals[0])?.share??0
  }
 }
 return {displayLog:reactions,history,capacity,absorption,lifetime,names,policies,empty,hatch,enable,project,remember,advance,familiar,estimate,assign,feel,swallow,tick}
})()
if(typeof module!=='undefined')module.exports=Digestion
