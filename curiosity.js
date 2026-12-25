'use strict'

// Each canopy shape has a shared luminous symbiont. Flash first, then
// particles drifting up or down. Only the physical world sees the rule.
const Curiosity=(()=>{
 const lakeWidth=typeof module==='undefined'?TankWidth:require('./tank-width')
 const K=typeof module==='undefined'?Kelp:require('./kelp')
 const modes={watch:'Watch only',progress:'Seek learning progress',surprise:'Seek surprise'}
 const experts=['Steady flow','Flash color','Even odds']
 const rules=['Steady','Color predicts flow','Random']
 const clamp=(v,min=0)=>Math.min(1,Math.max(min,v))
 function mix(x){
  x=Math.imul(x^(x>>>16),0x7feb352d)
  x=Math.imul(x^(x>>>15),0x846ca68b)
  return (x^(x>>>16))>>>0
 }
 function pattern(seed){
  const order=[0,1,2]
  for(let j=2;j>0;j--){
   const i=mix(seed+j)%(j+1)
   ;[order[i],order[j]]=[order[j],order[i]]
  }
  return order
 }
 function pulse(seed,rule,kind,round){
  const key=mix(seed^Math.imul(kind+1,0x937ac133))
  const bits=mix(key+Math.imul(round+1,0x9e3779b1))
  const flash=bits&1
  const down=rule===2?(bits>>1)&1:(key&1)^(rule===1?flash:0)
  return {flash,down}
 }
 function phase(p){
  const sys=p.curiosity,t=p.t-sys.since
  if(t%4!==1)return
  const round=Math.floor(t/8)
  sys.beats=sys.order.map((rule,k)=>{
   const b=pulse(sys.water,rule,k,round)
   return t%8===1?{flash:b.flash}:{down:b.down}
  })
 }
 function flow(p,o){
  if(!p.curiosity.beats[0]||p.curiosity.beats[0].down==null)return 0
  let v=0
  for(const b of p.forest.beds){
   let x=Math.abs(b.x-o.x),y=Math.abs(b.y-o.y)
   x=Math.min(x,lakeWidth-x);y=Math.min(y,720-y)
   const edge=1-(x*x+y*y)/(b.radius*b.radius)
   if(edge>0)v+=.52*edge*clamp(1-Math.abs(o.z-K.crown(b))/55)*(p.curiosity.beats[b.kind].down?1:-1)
  }
  return v
 }
 function memory(){
  return {n:0,steady:.5,color:[.5,.5],loss:[0,0,0],past:[],gain:0,error:0,total:0}
 }
 function hatch(p,c,parent){
  const k=mix(p.curiosity.water^Math.imul(c.id,0x9e3779b1)^0xf8a1706a)
  const gene=parent?clamp(parent.curiosity.gene+.12*((k&65535)-(k>>>16))/65535):k/4294967296
  c.curiosity={gene,models:K.kinds.map(memory),pending:[],turns:0}
 }
 function enable(w,mode='watch'){
  if(!Object.hasOwn(modes,mode))throw Error('Unknown curiosity mode')
  const seed=mix(w.basins[0].imagination.seed^0x1ee21)
  for(const p of w.basins){
   if(!p.pain||!p.forest)throw Error('Start a combined sea with a body map')
   if(p.curiosity){p.curiosity.mode=mode;continue}
   p.curiosity={mode,since:p.t,water:mix(seed+p.basin.i),order:pattern(seed),beats:[],
    trials:0,missed:0,lessons:0,turns:0}
   for(const c of p.cells)hatch(p,c)
  }
  return w
 }
 // Experts predict the same binary sensory outcome. A private gate for
 // each visible shape trusts low recent squared error, before the label.
 function forecast(m,flash){
  const votes=[m.steady,m.color[flash],.5]
  const w=m.loss.map(e=>Math.exp(-3*e)),sum=w[0]+w[1]+w[2]
  const gate=w.map(v=>v/sum)
  return {flash,votes,gate,value:votes.reduce((s,v,i)=>s+v*gate[i],0)}
 }
 function lesson(m,r,y){
  const loss=(r.value-y)**2
  // Score both models on this same unseen observation. Keep both color
  // predictions from each previous version so the comparison is paired.
  const old=m.past[0]?.[r.flash]??.5
  const gain=(old-y)**2-loss
  m.past.push([forecast(m,0).value,forecast(m,1).value])
  if(m.past.length>6)m.past.shift()
  m.gain+=.32*(gain-m.gain)
  m.error+=.32*(loss-m.error)
  m.total+=loss
  for(let i=0;i<3;i++)m.loss[i]=.87*m.loss[i]+(r.votes[i]-y)**2
  m.steady+=.4*(y-m.steady)
  m.color[r.flash]+=.48*(y-m.color[r.flash])
  m.n++
 }
 function interest(m,mode){
  if(m.n<3||mode==='watch')return 0
  return mode==='progress'?clamp(5*(m.gain-.015)):clamp(3*m.error)
 }
 function plan(p,c,a){
  if(!a.view?.length||!p.memory||!p.forecast||!p.reinforce||a.meal>=0||a.integration.next.asleep||
   a.alarm||a.evade||a.rest||a.contact?.ascent||a.victim||a.relay||a.surfacing||a.integration.sky.hazard||
   a.polyp||a.pursuit||a.route||a.maneuver!=null||a.rim||a.face?.near||a.warning?.peak>=.14||
   a.hurt?.levels.some(x=>x>.1)||c.body.breath>.3||c.body.distress>.12||c.body.hunger>.8)return
  const m=c.curiosity
  let best=0,target
  for(const v of a.view){
   const drive=interest(m.models[v.kind],p.curiosity.mode)
   if(drive>best&&Math.hypot(v.front,v.side)>16){best=drive;target=v}
  }
  if(!target)return
  const weight=.45*m.gene*best
  const turn=clamp(2*Math.atan2(target.side,target.front),-1)
  const delta=weight*(turn-a.turn)
  if(Math.abs(delta)<.001)return
  a.turn+=delta
  a.investigate={kind:target.kind,delta}
  a.behavior='Watching the canopy'
  delete a.choice;delete a.policy
 }
 // Decisions can be inspected any number of times. Only the actual
 // stroke records a flash, resolves a forecast or awards interest.
 function commit(p,c,a){
  const sys=p.curiosity,m=c.curiosity
  if(a.investigate){sys.turns++;m.turns++}
  if(!p.memory||!p.reinforce||!p.forecast||p.frozen||a.integration.next.asleep){
   sys.missed+=m.pending.length;m.pending.length=0
   if(!p.memory&&m.models.some(x=>x.n))m.models=K.kinds.map(memory)
   return
  }
  const t=(p.t-sys.since)%8
  if(t===1){
   for(const {kind} of a.view||[]){
    if(m.pending.some(r=>r.kind===kind))continue
    m.pending.push({...forecast(m.models[kind],sys.beats[kind].flash),kind})
    sys.trials++
   }
  }else if(t===5){
   for(const r of m.pending){
    if(!a.view?.some(v=>v.kind===r.kind)){sys.missed++;continue}
    lesson(m.models[r.kind],r,sys.beats[r.kind].down)
    sys.lessons++
   }
   m.pending.length=0
  }
 }
 return {enable,hatch,phase,flow,plan,commit,memory,forecast,lesson,interest,modes,experts,rules,pattern,pulse}
})()
if(typeof module!=='undefined')module.exports=Curiosity
