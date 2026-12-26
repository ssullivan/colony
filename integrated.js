'use strict'

// The same hybrid and online learners as the time lab, attached to one
// resident body. Only commit() changes its memories. Inspection is pure.
const Integrated=(()=>{
 const T=typeof module==='undefined'?Temporal:require('./temporal')
 const D=typeof module==='undefined'?Dreaming:require('./dreaming')
 const M=typeof module==='undefined'?MetaClock:require('./metaclock')
 const C=typeof module==='undefined'?Calibration:require('./calibration')
 const S=typeof module==='undefined'?Skepticism:require('./skepticism')
 const W=typeof module==='undefined'?Column:require('./column')
 const clamp=v=>Math.min(1,Math.max(0,v))
 function hatch(p,c,parent){
  const sys=p.integrated,old=parent?.temporal
  const draw=()=>{
   sys.state=(Math.imul(sys.state,1664525)+1013904223)>>>0
   return sys.state/4294967296
  }
  const g=old?T.mutate(old.g,draw):T.genome(sys.mode==='competition'?(c.id-1)%6:4,draw)
  const t=c.temporal=T.animal(g,c.id,c.x,c.y,c.a,c.gen)
  t.phase=draw()*2*Math.PI
  M.inherit(t,sys.state,old)
  D.inherit(t,sys.state,old)
  if(!old){
   t.mind.cal=C.create()
   S.inherit(t,'evolving',sys.state)
  }
 }
 function enable(p,mode='hybrid'){
  if(!p.column||p.integrated)return p
  p.integrated={mode,state:(p.state^0x5073b39d)>>>0,since:p.t,
   dreams:0,trials:0,accepted:0,sleep:0,ticks:0,error:0,samples:0,energy:0}
  for(const c of p.cells)hatch(p,c)
  return p
 }
 const hazard=threat=>!!threat&&threat.dist<72
 function plan(p,c,a,threat){
  const t=c.temporal,m=t.mind
  const target=a.targets?.[0],near=!!target&&!a.route&&target.dist<50
  const sky={on:near,hazard:hazard(threat),cue:a.inputs[9]}
  const sun=c.hydro?.skin?.light??W.light(p,c)
  // Sleep uses the time lab's body oscillator and wake receptor. An acute
  // threat or low oxygen can interrupt rest even without a food signal.
  const reserves=c.body?118*(1-c.body.hunger):c.e
  const next={g:t.g,e:reserves,pressure:t.pressure,asleep:t.asleep,left:t.left,
   mind:{x:m.x,y:m.y,dream:true}}
  if(c.plasticMind?.mode==='unified'){
   M.advance(next,sun)
   const result=T.brain(t.g,p.memory?t.memory:Array(t.memory.length).fill(0),a.inputs,-1,a.nerves)
   a.integration={next,sky:{},sun,...result}
   return
  }
  T.sleep(next,[0,0,0,0,0,0,+near],sun)
  if(a.hurt?.severity>=.42||sky.hazard||(c.body?c.body.distress>.35:c.air<.2))next.asleep=false
  a.integration={next,sky,sun}
  if(next.asleep)return
  const result=T.brain(t.g,p.memory?t.memory:Array(t.memory.length).fill(0),a.inputs,-1,a.nerves)
  a.integration.state=result.state
  const out=result.out
  a.turn=.72*a.turn+.28*out[0]
  a.thrust=.72*a.thrust+.14*(1+out[1])
  // The east/west landmarks don't exist here. Estimate the cost of the
  // current visible trip using the learned speed, reserves and forecast.
  if(!sky.hazard&&target){
   const speed=Math.max(.5,c.experience?.motion?.speed||1.25+3*c.g[0])
   const cost=.16*target.dist/speed
   const margin=clamp((reserves-cost)/20)
   const effort=clamp(.32+.36*margin+.2*m.forecast+.12*a.inputs[5])
   a.thrust=.65*a.thrust+.35*effort
  }else if(!sky.hazard)a.thrust*=1-.26*m.forecast
  if(p.signals)for(let i=0;i<3;i++)a.emit[i]=.7*a.emit[i]+.3*Math.max(0,out[i+2])
 }
 function rest(a){
  a.meal=-1;a.victim=null;a.alarm=null;a.relay=false
  a.turn=a.thrust=a.dive=0;a.rest=true;a.behavior='Sleeping'
  a.emit.fill(0)
  if(a.language)a.language.light=a.language.sound=null
 }
 function commit(p,c,a){
  const t=c.temporal,m=t.mind,sys=p.integrated,{next,sky,sun,state}=a.integration
  const was=t.asleep,prior=m.n,loss=m.error,dreams=m.dreams,trials=m.attempts,kept=m.kept
  t.age++;t.e=next.e;t.pressure=next.pressure;t.left=next.left;t.phase=next.phase;t.asleep=next.asleep
  m.x=next.mind.x;m.y=next.mind.y
  if(!p.memory){
   if(m.dream.input.length)D.reset(m)
   m.pending.length=0;m.trial=null;m.forecast=.16
  }
  const fee=(p.memory&&c.plasticMind?.mode!=='unified'?D.update(t,sky,sun,2,was):0)+T.costs[t.g.type]*(t.asleep ? .24:1)+.005
  if(state)t.memory=state
  sys.ticks++;sys.sleep+=+t.asleep;sys.energy+=fee
  sys.samples+=m.n-prior;sys.error+=m.error-loss;sys.dreams+=m.dreams-dreams
  sys.trials+=m.attempts-trials;sys.accepted+=m.kept-kept
  c.e-=fee
  return t.asleep
 }
 return {resetDream:D.reset,enable,hatch,hazard,plan,rest,commit}
})()
if(typeof module!=='undefined')module.exports=Integrated
