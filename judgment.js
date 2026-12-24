'use strict'

// A swimmer samples one adviser per bout. All three predictions can be
// checked against later sensations. Only one course of action is lived.
const Judgment=(()=>{
 const modes=['predict','trend','hold'],names=['Learned','Trend','Steady']
 const policies={utility:'Experienced payoff',accuracy:'Forecast accuracy',random:'Random choice'}
 const needs=['Settled','Hungry','Breathing hard']
 const duration=40,fee=.0008
 const next=state=>(Math.imul(1664525,state)+1013904223)>>>0
 const blank=()=>[0,0,0]
 const record=()=>({mass:blank(),sum:blank()})
 const clamp=x=>Math.max(-1,Math.min(1,x))
 function hatch(p,c,parent){
  let state=(p.judgment.seed^Math.imul(c.id,0x4b938a6d))>>>0
  function draw(){return (state=next(state))/4294967296}
  const genes=Array.from({length:3},(_,i)=>parent?
   Math.max(0,Math.min(1,parent.review.genes[i]+.10*(draw()-draw()))):draw())
  c.review={state,genes,global:record(),local:needs.map(record),errors:[record(),record()],
   completed:0,history:[],active:null}
 }
 function enable(w,policy='utility'){
  for(const p of w.basins){
   if(p.judgment)continue
   p.anticipation.mode='review'
   p.judgment={policy,since:p.t,seed:(p.state^0xcaf3e217)>>>0,starts:blank(),done:blank(),reward:blank(),energy:0}
   for(const c of p.cells)hatch(p,c)
  }
  return w
 }
 function context(b){
  return b.distress>.12||b.breath>.58?2:b.hunger>.44?1:0
 }
 function update(row,arm,outcome,retention){
  for(let i=0;i<3;i++){
   row.mass[i]*=retention;row.sum[i]*=retention
  }
  row.mass[arm]++;row.sum[arm]+=outcome
 }
 function calibrate(m,rough,r){
  const row=m.errors[rough]
  for(const [i,key] of ['p','l','h'].entries()){
   const miss=(r.x-r[key+'x'])**2+(r.y-r[key+'y'])**2
   row.mass[i]=.94*row.mass[i]+1
   row.sum[i]=.94*row.sum[i]+miss
  }
 }
 function evaluate(m,need,rough,policy,delayed){
  const [focus,decisiveness]=m.genes
  const g=m.global,l=m.local[need],e=m.errors[rough]
  const values=modes.map((_,i)=>{
   const general=g.sum[i]/(1+g.mass[i])
   const prior=3-.75*focus*3
   return clamp((l.sum[i]+prior*general)/(l.mass[i]+prior)+.6*(delayed?.[i]??0))
  })
  const errors=modes.map((_,i)=>e.sum[i]/Math.max(1,e.mass[i]))
  const weights=modes.map((_,i)=>{
   const score=policy==='accuracy'?-Math.log(.03+errors[i]):policy==='utility'?4*values[i]:0
   return Math.exp(score*(.8+1.2*decisiveness))
  })
  const total=weights.reduce((a,b)=>a+b)
  // Reserve 15% of decisions for uniform exploration.
  const odds=weights.map(w=>.05+.85*w/total)
  return {need,rough,values,errors,odds}
 }
 // Reading, inspecting and comparing alternatives never consume a draw.
 function choose(p,c,rough){
  if(!p.memory||!p.forecast)return null
  const m=c.review
  if(m.active)return m.active.choice
  const choice=evaluate(m,context(c.body),rough,p.judgment.policy,c.palate?.advisers)
  const draw=next(m.state)/4294967296
  const i=draw<choice.odds[0]?0:draw<choice.odds[0]+choice.odds[1]?1:2
  choice.arm=m.override??i
  return choice
 }
 function payoff(b){
  // Taste is signed, with no access to calories, fitness or population.
  const meal=clamp(b.good-b.bad)
  return clamp(.72*meal+.32*(b.hunger-b.endHunger)-(.48*b.strain+.32*b.threats)/b.ticks)
 }
 function finish(p,c,a){
  const m=c.review,sys=p.judgment,choice=a.shear.choice
  if(!choice||a.integration.next.asleep){
   m.active=null
   if(!p.memory){
    m.global=record();m.local=needs.map(record);m.errors=[record(),record()]
    m.completed=0;m.history=[]
   }
   return
  }
  const arm=choice.arm
  if(!m.active){
   m.state=next(m.state)
   m.active={choice,hunger:a.inputs[5],ticks:0,good:0,bad:0,threats:0,strain:0}
   sys.starts[arm]++
  }
  const b=m.active
  b.ticks++
  if(p.digestion)b.bites=(b.bites||0)+Number(!!a.swallowed)
  if(!a.swallowed){b.good+=+(a.intake>0);b.bad+=+(a.intake<0)}
  b.threats+=+a.integration.sky.hazard
  b.strain+=Math.max(c.body.distress,c.body.breath*.5)
  b.endHunger=c.body.hunger
  if(b.ticks<duration)return
  const reward=payoff(b)
  if(p.reinforce&&!p.frozen){
   const retention=.73+.26*m.genes[2]
   update(m.global,arm,reward,retention)
   update(m.local[choice.need],arm,reward,retention)
  }
  m.history.unshift({...b,reward})
  if(m.history.length>8)m.history.pop()
  m.completed++
  sys.done[arm]++;sys.reward[arm]+=reward
  m.active=null
 }
 return {modes,names,policies,needs,duration,fee,enable,hatch,choose,evaluate,calibrate,context,payoff,finish}
})()
if(typeof module!=='undefined')module.exports=Judgment
