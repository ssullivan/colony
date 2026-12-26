'use strict'

// A private contextual value readout for the search phase. The existing
// short burst learner takes over as soon as prey comes within 42 units.
const Patient=(()=>{
 const brain=typeof module==='undefined'?Ambush:require('./ambush')
 const actions=['Wait','Pulse','Relocate','Pursue'],span=24
 const zeros=n=>Array(n).fill(0)
 const dot=(x,y)=>x.reduce((s,v,i)=>s+v*y[i],0)
 const clip=x=>Math.max(-1,Math.min(1,x))
 function hatch(c,ambush,parent){
  c.patient={w:actions.map(()=>zeros(12)),active:null,credit:null,glow:false,still:false,
   counts:zeros(4),updates:0,empty:0,approaches:0,lessons:0,
   bursts:0,misses:0,blocked:0,catches:0,burn:0,lit:0,last:null,history:[]}
  if(ambush&&c.arms.style===2)brain.hatch(c,parent)
 }
 // Keep founding bodies, food and weather. Change only excess styles.
 function enable(w,mode='learn',ambush=null){
  if(ambush&&!['learn','fixed'].includes(ambush))throw Error('Unknown ambush mode')
  if(!['balanced','fixed','learn'].includes(mode))throw Error('Unknown hunting mode')
  if(w.basins.some(p=>p.t||!p.life100||!p.hunt90||p.patient))throw Error('Start from a new Combined sea')
  const hunters=w.basins.flatMap(p=>p.cells.filter(c=>c.hunter))
  const slots=[0,0,0],extra=[]
  for(let i=0;i<hunters.length;i++)slots[i%3]++
  for(const c of hunters){
   if(slots[c.arms.style])slots[c.arms.style]--
   else extra.push(c)
  }
  for(const c of extra){
   const k=slots.findIndex(v=>v>0)
   c.arms.style=k;slots[k]--
  }
  if(mode!=='balanced'){
   if(w.ocean)w.ocean.patient=mode
   if(ambush&&w.ocean)w.ocean.ambush=ambush
   for(const p of w.basins)initialize(p,mode,ambush)
  }
  return w
 }
 function initialize(p,mode,ambush){
  p.patient={mode,drawn:0,avoided:0,lessons:0}
  if(ambush)p.patient.ambush=ambush
  for(const c of p.cells)if(c.hunter)hatch(c,ambush)
 }
 function stop(c){
  const m=c.patient
  if(m?.ambush)brain.clear(m)
  if(m){m.active=m.credit=null;m.glow=m.still=false}
 }
 function canLearn(p){
  return p.memory&&p.reinforce&&!p.frozen&&p.patient.mode==='learn'&&p.hunt90.mode==='learn'
 }
 function adjust(m,e,reward,rate){
  const row=m.w[e.kind],x=e.x
  const step=rate*(reward-dot(row,x))/Math.max(1,dot(x,x))
  for(let i=0;i<x.length;i++)row[i]=clip(row[i]+step*x[i])
  m.updates++
 }
 function choose(c,x,seen,deep,sample){
  const prior=[.13,.17,.025,seen?.39:0]
  const values=c.patient.w.map((row,i)=>prior[i]+dot(row,x))
  const allowed=deep?[0,1,2]:[2]
  if(seen)allowed.push(3)
  if(sample<.12)return allowed[Math.floor(sample*allowed.length/.12)]
  return allowed.reduce((a,b)=>values[b]>values[a]?b:a)
 }
 function plan(c,a,h,steer,deep,sample){
  const m=c.patient
  if(!m||c.arms.style!==2||a.integration.sky.hazard||a.contact?.ascent)return false
  const old=m.active
  const t=h.target,seen=!!t
  if(!deep&&!seen&&!old)return false
  const x=[1,+h.cover,+seen,seen?Math.min(1,Math.hypot(...t)/130):0,
   c.body.hunger,c.body.breath,c.body.pressure,c.hydro?.skin?.light??0,...c.nose.sense.slice(0,2),a.hidden[0],a.hidden[1]]
  const kind=old?.kind??choose(c,x,seen,deep,sample)
  if((kind<2&&!deep)||(kind===3&&!seen))return false
  a.patient104={kind,x,glow:kind===1&&(old?.steps??0)%8<4,seen}
  a.behavior=['Waiting in darkness','Pulsing lure','Relocating','Closing on prey'][kind]
  if(kind<2){
   a.thrust*=.09;a.dive*=.12;a.rest=true
   if(a.patient104.glow)a.cost+=.018
  }else if(kind===2){
   const side=c.id%2?1:-1
   a.turn=.33*a.turn+side*((old?.steps??0)<5?.58:.035)
   a.thrust=.86;a.dive=clip(.3*a.dive+.9*(.76-c.body.pressure))
  }else{
   const [f,s,z]=t,u=Math.cos(c.a),v=Math.sin(c.a)
   steer(c,a,u*f-v*s,v*f+u*s,z,.9,.97)
   a.cost+=.014
  }
  return true
 }
 function event(c,name){
  const m=c.patient
  m.history.unshift({age:c.age,name})
  if(m.history.length>6)m.history.pop()
 }
 function strike(c,outcome){
  const m=c.patient
  if(!m)return
  if(outcome==='missed'||outcome==='lost'){
   m.misses++
   event(c,outcome==='lost'?'Lost sight':'Missed burst')
  }
 }
 function finish(p,c,a){
  const m=c.patient
  if(!m)return
  m.last=a.behavior||'Searching'
  if(a.catch90==='landed'){m.catches++;event(c,'Caught prey')}
  if(a.catch90==='defended'){m.blocked++;event(c,'Defended')}
  if(!p.memory){if(m.ambush)brain.erase(c);else hatch(c);return}
  if(a.dead||a.integration.next.asleep||a.surfacing||a.withdraw||p.hunt90.mode==='off'){
   stop(c);return
  }
  if(m.ambush)return brain.finish(c,a,canLearn(p)&&p.patient.ambush==='learn',event)
  const q=a.patient104
  m.still=!!q&&q.kind<2
  m.glow=m.still&&q.glow
  if(m.glow)m.lit++
  if(m.credit&&--m.credit.left<=0)m.credit=null
  if(q&&!m.active){
   m.active={kind:q.kind,x:q.x,steps:0,cost:0,seen:q.seen}
   m.counts[q.kind]++
  }
  const e=m.active
  if(!e)return
  if(q){
   e.steps++
   e.cost+=.045*Math.abs(a.thrust)+.03*Math.abs(a.dive)+.03*c.body.breath+(q.glow?.018:0)
  }
  const sight=a.hunt90?.target
  const found=!!a.catch90||!!sight&&(!e.seen||Math.hypot(...sight)<=42)
  if(!found&&q&&e.steps<span)return
  m.active=null
  if(!q&&!found&&e.kind!==3)return
  const reward=(found?.38:-.26)-e.cost/Math.max(1,e.steps)
  if(found){
   m.approaches++
   m.credit={kind:e.kind,x:e.x,left:16}
  }else m.empty++
  if(canLearn(p))adjust(m,e,reward,.42)
  event(c,actions[e.kind]+(found?' · approach':' · empty'))
 }
 // Attach a fading search trace to the same mouth memory used for taste.
 // Only a later gut reaction supplies a nutritional teaching signal.
 function trace(c,r){
  const m=c.patient,e=m.active||m.credit
  if(m.ambush)return brain.trace(m,r)
  if(e)r.search104={kind:e.kind,x:e.x.slice(),strength:m.active?1:e.left/16}
 }
 function digest(p,c,r,share,signal){
  const e=r.search104
  if(!e||!canLearn(p))return
  if(e.rows){
   if(p.patient.ambush==='learn'&&c.patient.ambush)brain.digest(c.patient,r,share,signal)
   return
  }
  adjust(c.patient,e,signal,.65*share*e.strength)
  c.patient.lessons++
 }
 // The light and the body can become visible separately. A stationary
 // concealed body is recognized at close range even with a dark bulb.
 function perceive(p,c,see,lit){
  let threat=null,light=null
  for(const h of p.cells)if(h.hunter){
   const hidden=h.patient?.still&&!h.digest&&!h.surfacing
   const q=see(p,c,h,hidden?20:74)
   if(q&&(!threat||q.r<threat.r))threat=q
   if(!lit(h))continue
   const bulb={x:h.x+16*Math.cos(h.a),y:h.y+16*Math.sin(h.a),z:h.z-10}
   const v=see(p,c,bulb,90*Math.sqrt(h.patient?.power??1))
   if(v&&(!light||v.r<light.r))light=v
  }
  return {threat,light}
 }
 function caution(p,c,light,danger){
  const m=c.mind
  if(!m)return 0
  if(!p.memory){delete m.light104;return 0}
  const l=m.light104??={w:[0,0],pending:null}
  if(l.pending&&(danger||--l.pending.left===0)){
   if(canLearn(p)){
    const x=l.pending.x,step=.48*(+danger-dot(l.w,x))/dot(x,x)
    for(let i=0;i<x.length;i++)l.w[i]=clip(l.w[i]+step*x[i])
    p.patient.lessons++
   }
   l.pending=null
  }
  if(!light||danger)return 0
  const x=[1,1-light.r/90]
  l.pending??={x,left:12}
  return Math.max(0,clip(dot(l.w,x)))
 }
 return {brain,actions,span,hatch,enable,initialize,stop,choose,plan,strike,finish,trace,digest,perceive,caution}
})()
if(typeof module!=='undefined')module.exports=Patient
