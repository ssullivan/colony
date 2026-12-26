'use strict'

// v102. Planning is pure, including the inspector's alternate rollouts.
// No simulated copies of the sea, target handles or future labels.
const Deliberation=(()=>{
 const browser=typeof module==='undefined'
 const loop=browser?LoopBrain:require('./loop-brain')
 const planner=browser?Planning:require('./planning')
 const cells=browser?PlaceCells:require('./place-cells')
 const clamp=(x,lo=-1,hi=1)=>Math.min(hi,Math.max(lo,x))
 const pos=x=>clamp(x,0)
 const zeros=n=>Array(n).fill(0)
 const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0)
 const names=['Progress','Food in reach','Pain','Lost sight','Effort','Gill strain']
 const width=26
 function hatch(c,mode){
  c.deliberation={blind:mode==='noReview',model:names.map(()=>zeros(width)),judge:zeros(10),
   memory:names.map(()=>zeros(8)),last:zeros(8),previous:null,pending:null,fatigue:0,
   surprise:0,lessons:0,stored:0,decisions:0,rounds:0,revised:0,changed:0,stops:[0,0,0,0],
   predictions:0,loss:0,priorLoss:0,judgeLoss:0,interrupted:0,energy:0,summary:null}
  if(mode==='planning'||mode==='oneStroke')c.deliberation.planning=planner.hatch(mode==='oneStroke')
 }
 function update(w,x,err,rate){
  const step=rate*err/(.3+dot(x,x))
  for(let j=0;j<w.length;j++)w[j]=clamp(w[j]+step*x[j],-2,2)
 }
 function sense(c,a){
  const d=c.deliberation,b=c.body,h=c.hydro,t=h?.touch?.signal
  const left=t?Math.max(t[2],t[6],t[10]):0,right=t?Math.max(t[3],t[7],t[11]):0
  const [flow,slip,vertical]=h?.flow||[0,0,0]
  const wall=Math.max(...a.inputs.slice(6,9),t?.[0]||0,+!!a.face?.near)
  const targets=a.targets.filter(o=>!o.cue&&!o.route&&Number.isFinite(o.dist)).slice(0,4)
  const first=targets[0],old=d.previous
  // Apparent motion of the leading stimulus, discarded on a large jump.
  const drift=old&&first&&Math.abs(first.dist-old[2])<10&&Math.abs(first.side-old[0])<.5?
   [clamp(first.side-old[0]+(c.yawRate||0)*first.front),clamp((first.dist-old[2])/6)]:[0,0]
  const danger=pos(a.inputs[3]+a.inputs[4])
  const pain=a.hurt?.severity||0
  const scene=[1,b.hunger,b.breath,pain,wall,danger,first?.strength||0,first?.side||0]
  const motion=[flow,slip,vertical,left,right,...drift,d.fatigue]
  const recall=d.memory.map(row=>clamp(dot(row,scene)))
  return {targets,scene,motion,recall,wall,danger,pain,contact:targets.some(t=>t.mouth100)}
 }
 function encode(c,s){
  const b=c.body,d=c.deliberation,plan=c.loop100.plan
  const tokens=[[-1,b.hunger,b.breath,b.distress,b.pressure,b.change,c.memory[0],c.memory[1]]]
  for(const t of s.targets)tokens.push([1,t.strength,t.side,t.front,t.z/Math.max(1,t.dist),t.taste||0,
   t.want||0,t.prey100==null?0:(t.prey100-1.5)/1.5])
  const memories=cells.tokens(c.places?.cells,b.pressure)
  tokens.push(...memories)
  if(plan[3]>.12)tokens.push([0,.5,plan[0],plan[1],plan[2],.55,plan[3],0])
  if(s.trip){
   const {t,blocked,path}=s.trip
   tokens.push([0,t.strength,t.side,t.front,t.z/t.dist,+blocked,(path[1]?.[1]||0)/12,-.5])
  }
  tokens.push(s.motion,d.last,[s.wall,s.danger,...s.recall],zeros(8))
  return {x:Float64Array.from(tokens.flat()),recalled:memories.length>0,plan:plan[3]>.12}
 }
 function motor(turn,thrust,dive,pitch,bank,brake){
  return {turn:clamp(turn),thrust:clamp(thrust,-.62),dive:clamp(dive),
   pitch:clamp(pitch),bank:clamp(bank),brake:pos(brake)}
 }
 function current(a){
  return motor(a.turn,a.thrust,a.dive||0,a.pitch||0,a.bank||0,a.brake||0)
 }
 function effort(m){
  return pos(.62*Math.abs(m.thrust)+.17*Math.abs(m.dive)+.11*Math.abs(m.turn)+.06*Math.abs(m.pitch)+.04*Math.abs(m.bank))
 }
 // Motor primitives turn neural outputs into feasible strokes. Targets are
 // ranked again after each pass, before the separate outcome judge runs.
 function propose(c,a,s,x){
  const b=c.loop100,d=c.deliberation
  const code=i=>Array.from(x.subarray(8*i,8*i+8),Math.tanh)
  const core=code(0)
  if(s.trip)return planner.propose(s.trip,current(a),core)
  const ranked=s.targets.map((t,i)=>{
   const h=code(i+1)
   let value=0
   for(let k=0;k<8;k++)value+=h[k]*(b.genes[384+k]+b.w[k])
   const bias=Math.tanh(value)
   return {t,h,i,bias,score:.6*t.strength+.16*t.front+.28*(t.taste||0)+.32*bias}
  }).sort((a,b)=>b.score-a.score)
  const base=current(a)
  const options=[{name:'Continue',id:0,m:base,target:ranked[0],code:core}]
  for(const q of ranked.slice(0,2)){
   const {t,h}=q
   const side=t.side+1.6*s.motion[5]
   const yaw=2.1*Math.atan2(side,t.front)-.8*(c.yawRate||0)+.23*h[2]
   const dive=Math.tanh(t.z/13-.6*c.body.change+.2*h[4])
   const drive=.76+.22*h[1]-.17*d.fatigue-.16*Math.abs(h[6])
   options.push({name:'Pursue '+(q.i+1),id:1+q.i,target:q,code:h,
    m:motor(yaw,drive,dive,.8*dive+.18*h[3],.55*yaw+.2*h[5],0)})
  }
  if(ranked.length<2){
   const side=core[2]+s.motion[3]-s.motion[4]-s.motion[1]
   options.push({name:'Veer',id:5,code:core,target:ranked[0],
    m:motor(side<0?-.88:.88,.4+.22*core[1],core[4],core[3],core[5],0)})
  }
  const back=s.wall>.56||core[6]>.66
  options.push({name:back?'Reverse':'Coast',id:6,code:core,target:ranked[0],
   m:motor(.32*core[2],back?-.32-.2*Math.abs(core[6]):.05,.25*core[4],.2*core[3],.18*core[5],back?.8:.18)})
  return options
 }
 // One stroke ahead. Direction-dependent motor prediction plus a learned
 // residual per outcome. All inputs are sensed, inferred, or motor commands.
 function forecast(c,s,o){
  const d=c.deliberation,b=c.body,m=o.m,t=o.target?.t
  const speed=clamp(c.experience?.motion?.speed||2,.5,4)
  const yaw=.44*(c.yawRate||0)+.56*(.055+.38*c.g[2])*m.turn
  const along=t?t.front*Math.cos(yaw)+t.side*Math.sin(yaw):0
  const vertical=t?t.z/Math.max(1,t.dist):0
  const advance=t?clamp((along*m.thrust*speed+vertical*m.dive)/3):0
  const near=t?pos((25-t.dist)/10):0
  const cost=Math.abs(m.thrust),push=s.wall*pos(m.thrust)
  const danger=pos(s.danger+.2*s.pain)
  const anchor=[advance*(1-.7*push),near*pos(.5+advance),pos(.3*push+.13*danger),
   t?pos((1-t.strength)*.07-.06*advance):0,cost,pos(b.breath+.025*cost)]
  const features=[...s.scene,...s.motion,m.turn,m.thrust,m.dive,m.pitch,m.bank,along,near,advance,push,vertical]
  const predicted=anchor.map((v,i)=>clamp(v+dot(d.model[i],features),i?0:-1))
  if(!t)predicted[0]=predicted[3]=0
  return {features,anchor,predicted}
 }
 // Estimating consequences and valuing them are deliberately separate.
 function judge(c,o,predicted){
  const [progress,food,pain,lost,burn,breath]=predicted,h=c.body.hunger
  const taste=o.target?.t.taste||0
  const values=[1,...predicted,food*h,food*taste,progress*h]
  const prior=.46*progress+(.6+.36*h+.24*taste)*food-.95*pain-.46*lost-.085*burn-.42*breath
  return {values,prior,score:prior+dot(c.deliberation.judge,values)}
 }
 function eligible(c,a){
  return !a.integration.next.asleep&&!a.evade&&!a.integration.sky.hazard&&!a.withdraw&&!a.surfacing&&
   !(a.rival108&&a.rival108.k!==2)&&!a.patient104&&!a.alarm&&!a.relay&&!a.startled&&!a.warning?.acting&&!a.impact&&!a.release&&!a.contact?.ascent&&c.body.distress<.35&&c.body.breath<.55&&
   !a.rim&&!a.detour&&!a.journey&&!a.grip&&!a.builder&&!a.family?.challenge&&!a.shadow?.dodge&&
   a.maneuver==null&&!a.victim&&a.meal<0&&!a.rest&&!c.digest&&!a.polyp&&
   !a.grazing&&c.nest?.load==null&&!a.layout?.steer&&!(a.hurt?.severity>.35)
 }
 function review(c,a,s,blind=c.deliberation.blind,forced=0){
  const b=c.loop100,d=c.deliberation,g=b.gate
  const {x,recalled,plan}=encode(c,s)
  const t={grad:zeros(9),tokens:x.length/8,leaders:[],recalled,plan,forecastChange:false,learnedChange:false}
  let selected,previous,first,rounds=[],last,steps=0
  for(let pass=1;pass<=loop.limit;pass++){
   loop.block(x,b.genes)
   const candidates=propose(c,a,s,x)
   for(const o of candidates){
    const forecasted=forecast(c,s,o)
    Object.assign(o,forecasted,judge(c,o,forecasted.predicted))
    // A small continuity preference prevents score ties from causing thrashing.
    o.score+=(o.id===0?.025:0)+.034*(o.target?.bias||0)
    if(o.future){o.returnSignal=planner.score(s.trip,o);steps+=o.future.steps}
   }
   candidates.sort((a,b)=>b.score-a.score)
   selected=candidates[0];last=candidates
   if(!first)first=selected
   rounds.push({id:selected.id,name:selected.name,score:selected.score})
   t.leaders.push(selected.id);t.passes=pass
   const gap=selected.score-candidates[1].score,tie=Math.exp(-10*gap)
   if(pass===1)t.bucket=s.targets.length<2?0:tie<.5?1:2
   if(pass===loop.limit){t.stop='Budget';break}
   const pred=selected.predicted
   const risk=Math.max(pred[2],pred[3],pred[5],selected.returnSignal?.[1]||0)
   const features=[1-tie,tie,+(previous!=null&&previous!==selected.id),pos(.32-selected.score),
    c.body.hunger,c.body.breath,pass-1,d.surprise,risk]
   const prob=loop.probability(g,features,true),sample=loop.coin(c,pass)
   const satisfied=selected.score>.18&&gap>.1&&risk<.25&&d.surprise<.18
   const again=forced?pass<forced:!satisfied&&sample<prob
   if(!satisfied&&!forced){
    for(let k=0;k<t.grad.length;k++)t.grad[k]+=(+again-prob)*features[k]
    if(again!==(sample<loop.probability(g,features,false)))t.learnedChange=true
   }
   if(!again){t.stop=satisfied?'Good enough':'Gate stopped';break}
   previous=selected.id
   // Return the proposed move and its predicted consequences to the next
   // pass. The matched control withholds only this message.
   const message=[selected.m.turn,selected.m.thrust,...pred]
   if(selected.returnSignal)[message[2],message[5]]=selected.returnSignal
   x.set(blind?zeros(8):message,x.length-8)
  }
  t.aim=selected.target?.t
  return {selected,first,rounds,last,thought:t,trip:s.trip,steps}
 }
 function plan(p,c,a){
  if(!p.memory||!p.forecast||a.integration.next.asleep)return
  // A bite already in reach needs a trace for delayed digestion, even
  // when contact or a defensive reflex preempts motor deliberation.
  const mouth=a.targets.find(t=>t.mouth100)
  if(mouth){
   const s=sense(c,a)
   s.targets=[mouth]
   const {x}=encode(c,s)
   loop.block(x,c.loop100.genes)
   a.loopCode=Array.from(x.subarray(8,16),Math.tanh)
   a.contactTokens=x.length/8
   return
  }
  if(!eligible(c,a))return
  const s=sense(c,a)
  if(c.deliberation.planning)planner.observe(p,c,a,s)
  const r=review(c,a,s),o=r.selected
  a.review102=r;a.thought=r.thought
  if(o.id!==0){
   Object.assign(a,o.m)
   a.behavior='Deliberation · '+o.name
   a.stride=1
   delete a.policy;delete a.choice;delete a.pursuit;delete a.hunt90
  }
 }
 function brief(o){
  return {name:o.name,score:o.score,predicted:o.predicted.slice(),turn:o.m.turn,thrust:o.m.thrust}
 }
 function commit(p,c,a){
  const d=c.deliberation
  if(!p.memory){
   if(d.pending||d.decisions||d.lessons||d.planning?.map.length)hatch(c,d.planning?(d.planning.horizon===1?'oneStroke':'planning'):d.blind?'noReview':'deliberate')
   return
  }
  if(d.planning&&!p.routes)d.planning.map=[]
  if(!p.forecast||a.integration.next.asleep){d.pending=null;return}
  if(d.planning)planner.commit(c,a,d)
  const s=sense(c,a),r=a.review102
  if(a.contactTokens){
   const cost=.0002*a.contactTokens
   d.energy+=cost;c.e-=cost
  }
  const train=p.reinforce&&!p.frozen
  if(d.pending&&train)settle(d,d.pending,s,c)
  d.pending=null
  const first=s.targets[0]
  d.previous=first?[first.side,first.front,first.dist]:null
  const m=current(a)
  if(r){
   const o=r.selected,t=r.thought
   d.decisions++;d.rounds+=t.passes;d.stops[t.passes-1]++
   d.predictions+=r.last.length*t.passes
   if(o.id!==r.first.id)d.revised++
   if(o.id!==0)d.changed++
   const fee=.00013*r.last.length*t.passes
   d.energy+=fee;c.e-=fee
   d.summary={age:c.age,rounds:r.rounds,options:r.last.map(brief),stop:t.stop}
  }else d.interrupted++
  d.last=[m.turn,m.thrust,m.dive,m.pitch,m.bank,m.brake,d.surprise,d.fatigue]
  d.fatigue=.92*d.fatigue+.08*effort(m)
  if(!train)return
  // Train from protected strokes too. Recompute using the actual controls.
  const o=r?.selected||{m,target:first&&{t:first}}
  const f=r?o:forecast(c,s,o)
  const j=r?o:judge(c,o,f.predicted)
  const t=o.target?.t
  d.pending={age:c.age,features:f.features,anchor:f.anchor,predicted:f.predicted,values:j.values,prior:j.prior,
   scene:s.scene,remembered:!!t?.route,aim:t?[t.front,t.side,t.z/Math.max(1,t.dist)]:null,effort:effort(m),
   hunger:c.body.hunger,pain:s.pain,taste:t?.taste||0,progress:0}
 }
 function moved(c,a){
  if(c.deliberation.planning)planner.move(c)
  const r=c.deliberation.pending
  if(!r)return
  const eye=c.hydro?.eye??(a.strideCue&&{forward:a.strideCue.front,side:a.strideCue.side,down:0})
  if(r.aim&&eye){
   const [front,side,z]=r.aim
   r.progress=clamp((front*eye.forward+side*eye.side+z*eye.down)/3)
   if(a.review102)a.progress=r.progress
  }
  r.effort=c.effort??Math.abs(a.thrust)
 }
 function settle(d,r,s,c){
  const actual=[r.progress,+s.contact,pos(s.pain-r.pain),+!!(r.aim&&!r.remembered&&!s.targets.length),r.effort,c.body.breath]
  const errors=actual.map((v,i)=>v-r.predicted[i])
  const surprise=Math.sqrt(dot(errors,errors)/errors.length)
  const store=surprise>Math.max(.12,1.6*d.surprise)
  for(let i=0;i<actual.length;i++){
   update(d.model[i],r.features,errors[i],.25)
   if(store)update(d.memory[i],r.scene,errors[i]-dot(d.memory[i],r.scene),.52)
   d.loss+=errors[i]**2
   d.priorLoss+=(actual[i]-r.anchor[i])**2
  }
  if(store)d.stored++
  d.surprise=.9*d.surprise+.1*surprise
  const [advance,bite,pain,lost,burn,breath]=actual
  const payoff=clamp((.3+.25*r.hunger)*advance+bite*(.7+.3*r.hunger+.2*r.taste)-pain-.5*lost-.1*burn-.45*breath)
  const miss=payoff-r.prior-dot(d.judge,r.values)
  update(d.judge,r.values,miss,.12)
  d.judgeLoss+=miss**2;d.lessons++
  d.comparison={age:r.age,actual,predicted:r.predicted,surprise,store}
 }
 return {hatch,sense,forecast,judge,plan,review,commit,moved,settle,names}
})()
if(typeof module!=='undefined')module.exports=Deliberation
