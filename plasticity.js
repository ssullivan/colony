'use strict'

// Lifetime learning. The neural trunk is inherited, the heads start at zero.
// A normalized linear readout on nonlinear features predicts the next twelve
// receptors, energy gain, feeding and danger. No access to future pond state.
const Plasticity=(()=>{
 const zeros=n=>Array(n).fill(0)
 const clip=(x,b=1)=>Math.max(-b,Math.min(b,x))
 const D=14,F=28,N=15
 function init(){
  return {actor:zeros(6*D),critic:zeros(D),model:zeros(N*F),steps:0,td:0,error:0}
 }
 function dot(w,start,x){
  let sum=0
  for(let j=0;j<x.length;j++)sum+=x[j]*w[start+j]
  return sum
 }
 function features(action){
  const s=action.inputs
  return [1,...action.deep.features,s[2]-s[0],s[1],s[4]-s[3],s[5],s[7]]
 }
 function modelInput(a,turn,thrust){
  const s=a.inputs
  return [1,...a.deep.features,...s,turn,thrust,turn*thrust,
   turn*(s[2]-s[0]),thrust*s[1],turn*(s[4]-s[3]),thrust*s[7]]
 }
 function predict(head,a,turn,thrust,full=true){
  const f=modelInput(a,turn,thrust)
  if(!full)return dot(head.model,12*F,f)+dot(head.model,13*F,f)-dot(head.model,14*F,f)
  const y=zeros(N)
  for(let k=0;k<N;k++)y[k]=clip(dot(head.model,k*F,f))
  return y
 }
 function choose(p,c,a,options){
  const head=c.learned
  const x=features(a)
  const logits=options.map(o=>{
   const model=head&&p.forecast?clip(predict(head,a,o.turn,o.thrust,false)):0
   const actor=head&&p.reinforce?dot(head.actor,o.index*D,x):0
   return o.score*(p.precision??8)+actor+1.2*model
  })
  const best=Math.max(...logits)
  const probs=logits.map(v=>Math.exp(v-best))
  const sum=probs.reduce((s,v)=>s+v,0)
  for(let i=0;i<6;i++)probs[i]/=sum
  let chosen=logits.indexOf(best)
  if(p.reinforce&&p.training!==false){
   // Deterministic per-swimmer draw. Inspecting a brain consumes no randomness.
   let bits=Math.imul((c.id||1)^Math.imul((p.t||0)+1,0x9e3779b1),0x85ebca6b)
   bits=Math.imul(bits^(bits>>>16),0xc2b2ae35)
   let r=((bits^(bits>>>13))>>>0)/4294967296
   chosen=0
   while(chosen<5&&(r-=probs[chosen])>0)chosen++
  }
  a.policy={x,probs,chosen}
  return options[chosen]
 }
 function transition(c,action,reward,meal,terminal=false){
  const L=c.learned??=init()
  const prev=c.pending
  if(prev){
   if(prev.x){
    const {x}=prev
    const next=action&&!terminal?dot(L.critic,0,features(action)):0
    const delta=clip(prev.reward+(prev.long ? .985 : .94)*next-dot(L.critic,0,x),2)
    // Accumulate recent policy gradients through gaps without a target.
    const trace=prev.long?(L.trace??=zeros(6*D)):null
    L.td=delta
    for(let j=0;j<D;j++){
     L.critic[j]=clip(L.critic[j]+.04*delta*x[j],3)
     if(prev.policy||trace)for(let i=0;i<6;i++){
      const k=i*D+j
      const grad=prev.policy?x[j]*((i===prev.policy.chosen?1:0)-prev.policy.probs[i]):0
      if(trace)trace[k]=clip(.965*trace[k]+grad,4)
      L.actor[k]=clip(L.actor[k]+delta*(trace ? .006*trace[k] : .022*grad),2)
     }
    }
   }
   if(prev.f&&action){
    const f=prev.f
    const target=[...action.inputs,prev.gain,prev.meal,action.evade?1:0]
    const rate=.22/(.1+dot(f,0,f))
    let error=0
    for(let k=0;k<N;k++){
     const diff=target[k]-dot(L.model,k*F,f)
     error+=Math.abs(diff)
     for(let j=0;j<F;j++)L.model[k*F+j]+=rate*diff*f[j]
    }
    L.error+=.08*(error/N-L.error)
    L.steps++
   }
  }
  c.pending=terminal?null:{x:action.rewardOn?features(action):null,policy:action.policy||null, f:action.modelOn?modelInput(action,action.turn,action.thrust):null,
   long:action.long,reward,meal:meal?1:0,gain:clip(action.gain/23)}
 }
 // In the episodic lab, a hit is detected on the observation following
 // movement. Credit the command that got there and stop bootstrapping.
 function finish(c,action){
  if(!c.pending)return
  c.pending.reward=1
  c.pending.meal=1
  c.pending.gain=1
  transition(c,action,0,false,true)
 }
 function feedback(p,c,action,terminal=false){
  if(!p.reinforce&&!p.forecast){c.pending=null;return}
  action.long=!!p.regime
  action.rewardOn=p.reinforce
  action.modelOn=p.forecast
  const reward=clip(action.gain/23-.08*(action.discomfort||0)+.12*(action.progress||0)-(terminal?1:0))
  transition(c,action,reward,action.gain>1)
  if(terminal)transition(c,null,0,false,true)
 }
 return {choose,finish,feedback,predict,features,init,dot}
})()
if(typeof module!=='undefined')module.exports=Plasticity
