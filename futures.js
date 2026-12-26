'use strict'

// An action-conditioned, one-stroke change head beside the slower v113
// forecast heads. Only observed transitions can change these weights.
const Futures=(()=>{
 const loop=typeof module==='undefined'?LoopBrain:require('./loop-brain')
 const zero=n=>Array(n).fill(0)
 const clip=x=>Math.max(-1,Math.min(x,1))
 const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0)
 const layer=(w,x)=>Array.from({length:w.length/x.length},(_,i)=>{
  let v=0
  for(let j=0;j<x.length;j++)v+=w[i*x.length+j]*x[j]
  return Math.tanh(v)
 })
 const width=24
 function create(){
  return {w:Array.from({length:32},()=>zero(width)),cov:Array.from({length:width},(_,i)=>{
   const row=zero(width);row[i]=i<5?.003:i>=14?.01:.25;return row
  }),rotation:0,precision:1,lessons:0,last:null,pending:null,decisions:0,changes:0,reinforcements:0,
   reward:null,plastic:zero(9)}
 }
 // The same five controls as v113. Two more inherited projections read
 // the same recurrent workspace. No manoeuvre names or target coordinates.
 function propose(g,q){
  const extra=layer(g.branches,q.state.concat(1))
  return [q.motor,...[0,5].map(i=>{
   const a=extra.slice(i,i+5)
   if(!q.signed)a[1]=(1+a[1])/2
   return a
  })]
 }
 function forecast(d,context,q,motor){
  const r=q.raw,[turn,thrust,dive]=motor
  const x=[...motor,1,...r.slice(0,4),...context.slice(0,4),
   ...r.slice(0,4).map(v=>turn*v),...r.slice(0,4).map(v=>thrust*v),dive*r[3],thrust*dive]
  // For camera features there is no supplied bearing or matched pair.
  // Predict from the two lens setpoints and their realized positions.
  if(q.lens)x.splice(18,4,...q.lens.command,...q.lens.position)
  const future=r.map((v,i)=>clip(v+dot(d.w[i],x)))
  if(q.lens)return {motor,x,future}
  // A turn changes the two retinal axes together. Learn the signed
  // gain from motion experienced by this body, including its inertia.
  const angle=d.rotation*turn
  future[1]=clip(future[1]-angle*r[2])
  future[2]=clip(future[2]+angle*r[1])
  return {motor,x,future}
 }
 function trainTransition(d,r,y){
  // Recursive least squares with a bounded innovation. A disappearing
  // contact should not rewrite a lifetime of ordinary visual motion.
  const side=r.raw[1],front=r.raw[2],turn=r.x[0]
  const cross=side*(y[2]-r.future[2])-front*(y[1]-r.future[1])
  if(!r.lens){
   d.precision+=turn*turn*(side*side+front*front)
   d.rotation=clip(d.rotation+turn*.18*clip(cross/.18)/d.precision)
  }
  const px=d.cov.map(row=>dot(row,r.x)),den=1+dot(r.x,px)
  for(let i=0;i<width;i++)for(let j=0;j<width;j++)d.cov[i][j]-=px[i]*px[j]/den
  for(let i=0;i<32;i++){
   const e=.06*clip((y[i]-r.future[i])/.06)/den
   for(let j=0;j<width;j++)d.w[i][j]+=px[j]*e
  }
  d.lessons++
 }
 const modes=['unified','imagine','scrambled','motivation','noReward','inherited']
 const rewardMode=m=>m.mode==='unified'||m.mode==='motivation'||m.mode==='noReward'||m.mode==='inherited'
 // These extra draws follow the v113 genotype. They do not change
 // initialization of any shared adapter, encoder or motor gene.
 function inherit(m,make){
  const g=m.genes
  g.branches=make('branches',2*5*17,.6)
  g.evaluate=make('evaluate',8*(32+16+1),.5)
  g.value=make('value',9,.5)
  g.temperature=make('temperature',17,.4)
  if(rewardMode(m)){
   g.affect=make('affect',8*(32+32+16+8+1),.4)
   g.reward=make('reward',9,.5)
  }
 }
 function evaluate(m,q,o){
  const diff=o.future.map((v,i)=>Math.tanh(6*(v-q.raw[i])))
  const hidden=layer(m.genes.evaluate,diff.concat(q.state,1)).concat(1)
  const base=dot(m.genes.value,hidden)
  return {hidden,base,score:base+dot(m.future.plastic,hidden)}
 }
 // Read-only, including during inspection. The three projections share
 // exactly one observation, one context and one set of model weights.
 function decide(m,c,q){
  const d=m.future,options=propose(m.genes,q).map(a=>forecast(d,m.context,q,a))
  const shift=m.mode==='scrambled'?1:0
  let best=0
  for(let i=0;i<3;i++){
   const o=options[i]
   o.source=(i+shift)%3
   Object.assign(o,evaluate(m,q,options[o.source]))
   if(o.score>options[best].score)best=i
  }
  // Sample a categorical neural policy from birth. A heritable
  // temperature neuron controls the spread without a behavioural switch.
  const temperature=.02*Math.exp(2*Math.tanh(dot(m.genes.temperature,q.state.concat(1))))
  const weights=options.map(o=>Math.exp((o.score-options[best].score)/temperature))
  const sum=weights.reduce((a,b)=>a+b,0),sample=loop.coin(c,117)
  for(let i=0;i<3;i++)options[i].prob=weights[i]/sum
  const chosen=sample<options[0].prob?0:sample<1-options[2].prob?1:2
  q.alternatives={options,chosen}
  q.motor=options[chosen].motor
 }
 // Value learning receives a single evolved scalar, never a food,
 // survival, reproduction, specific action or exploration bonus.
 function update(m,q,prev,next){
  const d=m.future,g=m.genes
  const errors=q.raw.map((v,i)=>Math.abs(v-prev.future[i]))
  const x=q.raw.concat(errors,q.state,m.context.slice(0,8),1)
  const reward=Math.tanh(dot(g.reward,layer(g.affect,x).concat(1)))
  d.reward=reward
  if(m.mode==='noReward')return
  const delta=clip(reward+.9*next.score-prev.base-dot(d.plastic,prev.hidden))
  const rate=.08/(1+dot(prev.hidden,prev.hidden))
  for(let i=0;i<9;i++)d.plastic[i]=clip(d.plastic[i]+rate*delta*prev.hidden[i])
  if(prev.lens){
   // Score-function update on the sampled pre-tanh command. No target
   // distance, direct sharpness bonus or gradient from imagined outcomes.
   const {input,noise}=prev.lens,u=m.unified
   for(let i=0;i<2;i++)for(let j=0;j<17;j++){
    const k=i*17+j
    u.lens[k]=clip(u.lens[k]+.0004*delta*noise[i]*input[j]/.08)
   }
   u.lensLessons++
  }
  d.reinforcements++
 }
 function commit(m,q,train){
  const d=m.future,{options,chosen}=q.alternatives,o=options[chosen]
  if(train&&d.pending){
   if(rewardMode(m))update(m,q,d.pending,o)
   trainTransition(d,d.pending,q.raw)
  }
  d.pending=train?{lens:q.lens,x:o.x,raw:q.raw,future:o.future,hidden:o.hidden,base:o.base}:null
  d.decisions++
  if(chosen!==0)d.changes++
  d.last={chosen,options:options.map(v=>({motor:v.motor,source:v.source,score:v.score,prob:v.prob,future:v.future}))}
  return .0002*(3+Number(rewardMode(m)))
 }
 return {create,propose,forecast,train:trainTransition,modes,inherit,decide,commit}
})()
if(typeof module!=='undefined')module.exports=Futures
