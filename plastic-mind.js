'use strict'

// The animal sees only its own receptors. An evolved recurrent policy uses
// the last reflection and the current observation to issue the next stroke.
// The predictor sees the issued motor command, never a teacher's action.
const PlasticMind=(()=>{
 const browser=typeof module==='undefined'
 const block=browser?PlasticBlock:require('./plastic-block')
 const loop=browser?LoopBrain:require('./loop-brain')
 const futures=browser?Futures:require('./futures')
 const unified=browser?Unified:require('./unified')
 const modes={plastic:[8],world:[1,4,16,64],worldFixed:[1,4,16,64]}
 for(const name of futures.modes)modes[name]=modes.world
 const D=32,N=8,Y=40,A=5,Q=16+A+1,outputs=19
 const zero=n=>Array(n).fill(0)
 const bound=(x,b=1)=>Math.min(b,Math.max(-b,x))
 const rand=(count,draw,scale)=>Array.from({length:count},()=>scale*(draw()-draw()))
 const sigmoid=x=>1/(1+Math.exp(-x))
 function dot(w,k,x){
  let sum=0
  for(let i=0;i<x.length;i++)sum+=w[k+i]*x[i]
  return sum
 }
 function layer(w,x){
  return Array.from({length:w.length/x.length},(_,j)=>Math.tanh(dot(w,j*x.length,x)))
 }
 function hatch(p,c,parent){
  const mode=p.life100.mode,seed=p.life100.seed^Math.imul(0x2c9277b5,c.id)
  let s=seed
  const draw=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296)
  const old=parent?.plasticMind?.genes
  function inherit(key,n,scale){
   return old?old[key].map(x=>draw()<.04?bound(x+.04*(draw()-draw()),2):x):rand(n,draw,scale)
  }
  const genes={base:inherit('base',block.baseSize,.21),motor:inherit('motor',16*(2*D+17),.4),
   fins:inherit('fins',outputs*17,.6),rates:inherit('rates',3,.8)}
  c.plasticMind={mode,seed:s,genes}
  if(futures.modes.includes(mode))futures.inherit(c.plasticMind,inherit)
  if(mode==='unified')unified.inherit(c.plasticMind,inherit,old)
  if(mode==='inherited'&&!old){
   const start=browser?SwimmingGenes:require('./swimming-genes')
   genes.motor=start.motor.slice()
   genes.fins.splice(0,85,...start.fins)
   genes.branches=start.branches.slice()
  }
  reset(c.plasticMind)
 }
 function reset(m){
  cache.delete(m)
  if(m.genes.branches)m.future=futures.create()
  let s=m.seed
  const draw=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296)
  const horizons=modes[m.mode]
  Object.assign(m,{updates:0,lessons:0,samples:0,energy:0,histogram:zero(4),queue:[],tick:null,
   memory:zero(16),context:zero(D),slots:zero(N*D),last:null,
   adapters:block.init(draw),query:rand(D*Q,draw,.46),embed:rand(N*D*5,draw,1),
   gates:rand(N*D*5,draw,.5),stop:rand(D+2,draw,.3),
   heads:horizons.map(delay=>({delay,w:zero(Y*(D+1)),n:0,error:0,hold:0,last:null}))})
  if(m.mode==='unified')unified.reset(m)
 }
 function sense(c,a,waves){
  const v=a.inputs,b=c.body,g=c.gut
  const raw=[...a.retina113,v[3],v[4],v[6],v[7],v[8],c.hydro?.skin?.light,
   ...(c.nose?.sense||zero(4)),...(waves||zero(12)),b.hunger,b.breath,b.distress,b.pressure,g.full,g.nausea]
  return raw.map(x=>bound(Number(x)||0))
 }
 function act(p,c,a,waves){
  const m=c.plasticMind,raw=sense(c,a,waves)
  if(m.unified)return deliberate(p,c,a,raw)
  const x=raw.concat(p.memory?m.memory:zero(16),p.memory?m.context:zero(D),1)
  const state=layer(m.genes.motor,x),out=layer(m.genes.fins,state.concat(1))
  const motor=[out[0],(out[1]+1)/2,out[2],out[3],out[4]]
  const q=a.neural113={raw,state,motor,voice:out.slice(8)}
  if(m.future&&p.memory&&p.forecast&&!a.integration.next.asleep)futures.decide(m,c,q)
  ;[a.turn,a.thrust,a.dive,a.pitch,a.bank]=q.motor
  a.cost=0
  a.emit=p.signals?out.slice(5,8).map(v=>Math.max(0,v)):[0,0,0]
 }
 // Eight recurrent sensory tokens. The write gate and embedding for each
 // channel learn through the attention stack. The query includes the action.
 function tokens(m,r){
  const x=new Float64Array((N+1)*D)
  x.set(layer(m.query,r.query))
  if(r.read)for(let i=0;i<D;i++)x[i]+=r.read[i]
  for(let j=0;j<N;j++){
   const v=r.raw.slice(j*4,j*4+4).concat(1)
   for(let k=j*D;k<(j+1)*D;k++){
    const gate=sigmoid(dot(m.gates,k*5,v))
    x[D+k]=r.old[k]+gate*(Math.tanh(dot(m.embed,k*5,v))-r.old[k])
   }
  }
  return x
 }
 function predict(head,z){
  return Array.from({length:Y},(_,i)=>dot(head.w,i*z.length,z))
 }
 const loss=(a,b)=>a.reduce((s,v,i)=>s+(v-b[i])**2,0)/Y
 const cache=new WeakMap()
 function matrix(m){
  if(!cache.has(m))cache.set(m,block.merge(m.genes.base,m.adapters))
  return cache.get(m)
 }
 const read=x=>Array.from(x.subarray(0,D),Math.tanh).concat(1)
 const fee=.0002
 // Reflect on the current scene before sending any command. Re-entry
 // carries the sampled proposal, predicted sensory change and probabilities.
 // One continuous output per eye reads the final motor state. A private
 // Gaussian sample permits learning from the next real transition.
 function focus(m,c,state){
  const input=state.concat(1),u=m.unified
  const r=Math.sqrt(-2*Math.log(Math.max(1e-9,loop.coin(c,401))))
  const phase=2*Math.PI*loop.coin(c,402)
  const noise=[r*Math.cos(phase),r*Math.sin(phase)]
  const command=noise.map((z,i)=>Math.tanh(dot(u.lens,i*17,input)+.08*z))
  const target=command.map(v=>32*4**v)
  return {input,noise,command,target,position:u.focus.map(d=>Math.log2(d/32)/2)}
 }
 function deliberate(p,c,a,raw){
  const m=c.plasticMind,scene=unified.prepare(p,c,a,raw)
  const prior=p.memory?m.memory:zero(16),context=p.memory?m.context:zero(D)
  const r={start:p.t,raw,query:prior.concat(m.unified.last?.motor||zero(5),1),
   old:scene.slots,read:scene.space.read,focus:Math.floor(m.updates/4)%m.heads.length,rounds:[]}
  const x=tokens(m,r),g=matrix(m)
  let q,out
  for(let i=1;i<=4;i++){
   block.pass(x,g)
   r.z=read(x)
   const thought=context.map((v,j)=>Math.tanh(v+r.z[j]+r.read[j]))
   const state=layer(m.genes.motor,raw.concat(prior,thought,1))
   out=layer(m.genes.fins,state.concat(1))
   q={raw,state,signed:true,motor:out.slice(0,5),voice:out.slice(8)}
   q.lens=focus(m,c,state)
   if(p.memory&&p.forecast)futures.decide(m,c,q)
   const features=r.z.concat(i/4),prob=sigmoid(dot(m.stop,0,features))
   const round={features,prob,choice:q.alternatives?.chosen,motor:q.motor,value:predict(m.heads[r.focus],r.z)}
   r.rounds.push(round)
   if(i===4||i===p.passLimit||loop.coin(c,i+43)>=prob)break
   if(q.alternatives){
    const {options,chosen}=q.alternatives
    const diff=options[chosen].future.map((v,j)=>Math.tanh(6*(v-raw[j])))
    round.feedback=layer(m.genes.review,diff.concat(q.motor,options.map(o=>o.prob),1))
    for(let j=0;j<D;j++)x[j]+=round.feedback[j]
   }
  }
  r.target=raw.concat(q.state.slice(0,8))
  const effect=layer(m.genes.effectors,q.state.concat(1))
  const [jaw,lure,grip,release,nudge,sleep,display,wake]=effect
  const next=a.integration.next
  // Two neural logits compete for wakefulness. There is no timed wake,
  // danger interrupt, hunger threshold or prescribed sleeping schedule.
  next.asleep=sleep>wake
  next.pressure=Math.max(0,bound(next.pressure+(next.asleep?-.022:.0035)))
  if(next.asleep){
   q.motor=zero(5)
   q.voice=zero(11)
   delete q.alternatives
  }
  a.neural113=Object.assign(q,{record:r,scene,asleep:next.asleep})
  ;[a.turn,a.thrust,a.dive,a.pitch,a.bank]=q.motor
  a.actuators={jaw,lure,grip,release,nudge,display}
  a.rest=next.asleep
  a.emit=p.signals&&!a.rest?out.slice(5,8).map(v=>Math.max(0,v)):zero(3)
  a.cost=0
 }
 function saveDecision(m,c,q){
  const r=q.record,depth=r.rounds.length
  m.context=r.z.slice(0,D)
  m.histogram[depth-1]++
  if(depth>1&&q.alternatives){
   m.unified.repeated++
   if(r.rounds[0].choice!==q.alternatives.chosen)m.unified.switched++
  }
  m.last={depth,asleep:q.asleep,probs:r.rounds.map(v=>v.prob),motor:q.motor}
  m.updates++
  if((c.age+c.id)%4===0){
   r.forecasts=m.heads.map(h=>predict(h,r.z))
   m.queue.push(r)
  }
  return fee*(2+depth)
 }
 function launch(m,c,q,t){
  const r={start:t,raw:q.raw,query:q.state.concat(q.motor,1),old:m.slots,
   target:q.raw.concat(q.state.slice(0,8)),focus:m.updates%m.heads.length,rounds:[]}
  const x=tokens(m,r),g=matrix(m)
  m.slots=Array.from(x.subarray(D))
  for(let i=1;i<=4;i++){
   block.pass(x,g)
   r.z=read(x)
   const features=r.z.concat(i/4)
   const prob=sigmoid(dot(m.stop,0,features))
   r.rounds.push({features,prob,value:predict(m.heads[r.focus],r.z)})
   if(i===4||loop.coin(c,i+43)>=prob)break
  }
  r.forecasts=m.heads.map(h=>predict(h,r.z))
  m.context=r.z.slice(0,D)
  m.histogram[r.rounds.length-1]++
  m.last={depth:r.rounds.length,probs:r.rounds.map(v=>v.prob),motor:q.motor}
  m.queue.push(r)
  m.updates++
  return fee*(1+r.rounds.length)
 }
 function step(w,i,amount){
  w[i]=bound(w[i]+amount,2)
 }
 // Recompute a single bounded training tape with current weights, using
 // only the sensory input and recurrent state saved at launch. Gradients
 // sum over all uses of the shared block, stopping at the last observation.
 function replay(m,r,h,y){
  const g=matrix(m),tape=[],x=tokens(m,r)
  for(const round of r.rounds){
   block.pass(x,g,tape)
   // Stop gradient at the imagined branch. Only observed targets train the model.
   if(round.feedback)for(let j=0;j<D;j++)x[j]+=round.feedback[j]
  }
  const z=read(x),prediction=predict(h,z),dy=new Float64Array(x.length)
  for(let i=0;i<Y;i++)for(let k=0;k<D;k++)
   dy[k]+=(y[i]-prediction[i])*h.w[i*z.length+k]*(1-z[k]*z[k])/Y
  const {dx,dw}=block.gradient(tape,dy,g,m.adapters)
  const norm=Math.sqrt(dot(dw,0,dw)+dot(dx,0,dx))
  const rate=Math.exp(m.genes.rates[0])*.08/Math.max(1,norm)
  if(m.mode!=='worldFixed'){
   for(let i=0;i<dw.length;i++)step(m.adapters,i,rate*dw[i])
   cache.delete(m)
  }
  for(let k=0;k<D;k++){
   const u=tape[0].input[k]-(r.read?.[k]||0),d=rate*dx[k]*(1-u*u)
   for(let i=0;i<Q;i++)step(m.query,k*Q+i,d*r.query[i])
  }
  for(let j=0;j<N;j++){
   const v=r.raw.slice(j*4,j*4+4).concat(1)
   for(let k=j*D;k<(j+1)*D;k++){
    const gate=sigmoid(dot(m.gates,k*5,v)),u=Math.tanh(dot(m.embed,k*5,v))
    const d=rate*dx[D+k]*gate
    for(let i=0;i<5;i++){
     step(m.embed,5*k+i,d*v[i]*(1-u*u))
     step(m.gates,5*k+i,d*v[i]*(u-r.old[k])*(1-gate))
    }
   }
  }
  m.lessons++
 }
 function settle(m,r,i,y,train){
  const h=m.heads[i],forecast=r.forecasts[i]
  h.n++;m.samples++
  h.error+=loss(forecast,y)
  h.hold+=loss(r.target,y)
  h.last={start:r.start,forecast,actual:y}
  if(!train)return
  // Every head trains on every outcome. Rotate expensive shared-layer
  // credit among horizons independently of the measured error.
  if(i===r.focus){
   replay(m,r,h,y)
   for(let j=0;j<r.rounds.length-1;j++){
    const {features,prob,value}=r.rounds[j]
    const gain=loss(value,y)-loss(forecast,y)-fee*(r.rounds.length-j-1)
    const amount=Math.exp(m.genes.rates[2])*bound(4*gain,.15)*(1-prob)/(m.unified?1+dot(features,0,features):1)
    for(let k=0;k<features.length;k++)step(m.stop,k,amount*features[k])
   }
  }
  const current=predict(h,r.z),rate=.24*Math.exp(m.genes.rates[1])/(.5+dot(r.z,0,r.z))
  for(let j=0;j<Y;j++){
   const d=rate*(y[j]-current[j])
   for(let k=0;k<r.z.length;k++)step(h.w,j*r.z.length+k,d*r.z[k])
  }
 }
 function commit(p,c,a){
  const m=c.plasticMind,q=a.neural113
  if(m.unified){
   const eye=browser?Retina:require('./retina')
   eye.remember(m,a,p.t)
   if(m.genes.cones){
    const cost=(browser?Spectral:require('./spectral')).fee(m.genes.cones)
    m.energy+=cost;c.e-=cost
   }
   for(let i=0;i<2;i++){
    const power=1/m.unified.focus[i]
    const delta=(1/q.lens.target[i]-power)/3
    m.unified.focus[i]=1/(power+delta)
    const cost=.008*Math.abs(delta)
    m.energy+=cost;c.e-=cost
   }
  }
  if(!p.memory){
   if(m.tick!=null)reset(m)
   return
  }
  const train=!!(p.reinforce&&p.forecast&&!p.frozen)
  const continuous=m.tick===p.t-1&&train===m.train
  if((!m.unified&&a.integration.next.asleep)||!continuous){
   m.queue.length=0
   if(m.future)m.future.pending=null
  }
  m.tick=p.t;m.train=train
  if(!m.unified&&a.integration.next.asleep){
   m.memory.fill(0);m.context.fill(0);m.slots.fill(0)
   return
  }
  if(m.future){
   if(q.alternatives){
    const cost=futures.commit(m,q,train)
    m.energy+=cost;c.e-=cost
   }else m.future.pending=null
  }
  if(m.unified)unified.commit(m,q,train,continuous)
  m.memory=q.state
  const y=q.raw.concat(q.state.slice(0,8))
  for(const r of m.queue){
   const age=p.t-r.start
   for(let i=0;i<m.heads.length;i++)if(age===m.heads[i].delay)settle(m,r,i,y,train)
  }
  while(m.queue.length&&p.t-m.queue[0].start>=m.heads.at(-1).delay)m.queue.shift()
  if(m.unified||(c.age+c.id)%4===0){
   const debit=m.unified?saveDecision(m,c,q):launch(m,c,q,p.t)
   m.energy+=debit;c.e-=debit
  }
 }
 // Read a hypothetical one-step forecast without committing slots or learning.
 function preview(m,c,q,motor){
  const x=tokens(m,{raw:q.raw,old:m.slots,query:q.state.concat(motor,1)})
  for(let i=1;i<=4;i++){
   block.pass(x,matrix(m))
   const z=read(x)
   if(i===4||loop.coin(c,i+43)>=sigmoid(dot(m.stop,0,z.concat(i/4))))
    return predict(m.heads[0],z).slice(0,32)
  }
 }
 return {modes,hatch,act,commit,sense,tokens,preview}
})()
if(typeof module!=='undefined')module.exports=PlasticMind
