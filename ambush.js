'use strict'

// Inherited action values plus a separate lifetime readout. The only
// coordinates below are relative sightings from the existing eyes.
const Ambush=(()=>{
 const names=['Dark','Flash','Flicker','Steady','Rise','Descend','Pursue','Strike']
 const width=20,zeros=n=>Array(n).fill(0)
 const dot=(x,y)=>x.reduce((s,v,i)=>s+v*y[i],0)
 const clip=(v,r=1)=>Math.min(r,Math.max(-r,v))
 // Bias, cover, pressure, light, hunger, breath, hidden, scent, recent
 // silver, empty wait, sight, four silhouettes, closing, near, front,
 // pressure squared, visible copepods. Values are initial motor biases.
 const template=[
  {0:.06,1:.08,5:.16,9:-.16},
  {0:.24,1:.06,3:-.05,8:.22,9:-.36,13:.68,15:.08,18:-.08,19:.07},
  {0:.18,3:.035,8:.18,9:-.27,13:.59,15:-.06,19:.07},
  {0:.13,1:.04,8:.1,9:-.25,13:.53,15:.05},
  {0:.01,2:.26,5:.3,9:.34,10:-.16},
  {0:.03,2:-.25,5:-.2,9:.34,10:-.16},
  {0:.06,4:.12,11:.42,12:.53,14:.3,15:-.1,17:.06},
  {0:.19,4:.04,11:.52,12:.57,14:.53,16:.92,17:.04}
 ]
 function hatch(c,parent){
  const old=parent?.patient?.ambush
  let seed=Math.imul(c.id,0x5f356495)>>>0
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  const genes=template.map((row,k)=>zeros(width).map((_,i)=>
   clip((old?.genes[k][i]??row[i]??0)+(old?.018:.012)*(rand()-rand()),1.5)))
  c.patient.ambush={genes,w:names.map(()=>zeros(width)),prey:zeros(4),starts:zeros(names.length),
   idle:0,recent:0,last:null,changes:0,credit:[],light:[],releases:0,encounters:0}
  c.patient.power=0
 }
 function clear(m){
  m.active=null;m.still=m.glow=false;m.power=0
  const b=m.ambush
  b.credit=[];b.recent=b.idle=0
 }
 function erase(c){
  const m=c.patient,genes=m.ambush.genes
  hatch(c);m.ambush.genes=genes
  clear(m);m.updates=m.lessons=0
 }
 function display(k,step){
  return k===1?+(step%8<4):k===2?+(step%4<2):k===3?.5:0
 }
 function select(b,x,d,sample){
  const prior=b.genes.map(row=>dot(row,x))
  const scores=b.w.map((row,i)=>prior[i]+dot(row,x))
  const allowed=[0,1,2,3,4,5]
  if(Number.isFinite(d))allowed.push(d<=42?7:6)
  const best=values=>allowed.reduce((a,k)=>values[k]>values[a]?k:a)
  // Separate release timing from display quality. A good approach can
  // reinforce the lamp without delaying the strike that it made possible.
  const alternatives=allowed.filter(k=>k!==7)
  const display=alternatives.reduce((a,k)=>scores[k]>scores[a]?k:a)
  const threshold=Math.max(...alternatives.map(k=>prior[k]))
  const preferred=d<=42&&scores[7]>threshold?7:display,explore=sample<.07
  const kind=explore?allowed[Math.floor(allowed.length*sample/.07)]:preferred
  return {kind,explore,changed:!explore&&preferred!==best(prior),scores,threshold}
 }
 function plan(c,a,h,steer,sample){
  if(a.integration.sky.hazard||a.contact?.ascent)return false
  const m=c.patient,b=m.ambush,e=m.active,t=h.target
  const prey=t?a.targets[0].prey100:-1,d=t?Math.hypot(...t):Infinity
  const same=e&&e.prey===prey
  const closing=t&&same&&h.speed?clip((e.distance-d)/3):0
  const pressure=2*c.body.pressure-1
  const x=[1,+h.cover,pressure,c.hydro?.skin?.light??0,c.body.hunger,c.body.breath,
   a.hidden[0],c.nose.sense[0],b.recent,b.idle,+!!t,+(prey===0),+(prey===1),+(prey===2),
   +(prey===3),closing,clip((42-d)/20),t?t[0]/Math.max(1,d):0,pressure*pressure,
   +a.targets.some(o=>o.prey100===0)]
  // A new sighting can break a search. Reconsider strike timing every stroke.
  const choice=select(b,x,d,same?1:sample)
  if(same&&!t&&e.steps<24){choice.kind=e.kind;choice.changed=false}
  const k=choice.kind,step=same&&k===e.kind?e.steps:0
  const power=display(k,step)
  a.ambush105={...choice,x,prey,distance:t?d:null,power}
  if(k===7)return false // Give the burst learner the observed track.
  a.behavior=['Waiting in darkness','Flashing lure','Flickering lure','Steady light','Moving higher','Moving deeper','Closing on prey'][k]
  if(k<4){
   a.thrust*=.09;a.dive*=.12;a.rest=true;a.cost+=.018*power
  }else if(k<6){
   a.turn=.33*a.turn+(c.id%2?1:-1)*(step<5?.58:.035)
   a.thrust=.86;a.dive=clip(.3*a.dive+(k===4?-.56:.56))
  }else{
   const [f,s,z]=t,u=Math.cos(c.a),v=Math.sin(c.a)
   steer(c,a,u*f-v*s,v*f+u*s,z,.9,.97)
   a.cost+=.014
  }
  return true
 }
 function adjust(m,e,signal,rate){
  const b=m.ambush,row=b.w[e.kind]
  const step=rate*(signal-dot(row,e.x))/dot(e.x,e.x)
  for(let i=0;i<width;i++)row[i]=clip(row[i]+step*e.x[i])
  m.updates++
 }
 function outcome(m,e,reward,learn){
  if(!learn)return
  adjust(m,e,reward,.38)
  if(e.prey>=0){
   const v=m.ambush.prey
   v[e.prey]+=.12*(reward-v[e.prey])
  }
 }
 function finish(c,a,learn,event){
  const m=c.patient,b=m.ambush,q=a.ambush105,e=m.active
  const seen=a.hunt90?.target,prey=seen?a.targets[0].prey100:-1
  const d=seen?Math.hypot(...seen):null
  const caught=a.catch90==='landed',lost=a.catch90==='defended'
  const same=e&&prey===e.prey
  const continuing=e?.kind===7&&c.hunt90.pending&&same&&!caught&&!lost
  const end=e&&(caught||lost||!same||(!continuing&&q?.kind!==e.kind)||e.steps>=24)
  if(end){
   const contact=caught&&a.prey100===e.prey
   const discovered=e.prey<0&&!!seen
   const progress=same&&seen?clip((e.start-d)/25):0
   // A glimpse is weak evidence. Give more credit for actually closing
   // the gap, and keep the display eligible through the following burst.
   const value=contact?.8:lost?-.5:discovered?.16:!same?-.3:
    e.prey<0?-.18:e.kind===7?-.28:.5*progress-.05
   outcome(m,e,clip(value-e.cost/Math.max(1,e.steps)),learn)
   if(discovered||progress>.2||contact)m.approaches++
   else if(e.prey<0)m.empty++
   if(e.prey<0)b.idle=e.kind<4?1:0
   if(!caught&&!lost&&seen&&(same||discovered)){
    b.credit.unshift({kind:e.kind,x:e.x,age:c.age,prey})
    b.credit.length=Math.min(3,b.credit.length)
   }
   event(c,names[e.kind]+(contact?' · catch':discovered?' · sighting':progress>.2?' · closer':e.prey<0?' · empty':' · ended'))
   m.active=null
  }
  if(prey===2&&!same)b.encounters++
  b.recent=prey===2?1:b.recent*.96
  if(seen)b.idle=0
  b.credit=b.credit.filter(r=>!caught&&!lost&&c.age-r.age<20&&r.prey===prey)
  m.still=!!q&&q.kind<4
  m.power=q?.power??0;m.glow=m.power>0
  if(m.glow)m.lit++
  b.light.push(m.power)
  if(b.light.length>32)b.light.shift()
  if(q&&!m.active){
   m.active={kind:q.kind,x:q.x,prey,start:d,distance:d,steps:0,cost:0}
   b.starts[q.kind]++
   if(q.kind===7)b.releases++
   if(q.changed)b.changes++
   b.last={kind:q.kind,age:c.age,prey,distance:d,closing:q.x[15],scores:q.scores,threshold:q.threshold,explore:q.explore}
  }
  if(m.active){
   m.active.steps++;m.active.distance=d
   m.active.cost+=.045*Math.abs(a.thrust)+.03*Math.abs(a.dive)+.03*c.body.breath+.018*m.power
  }
 }
 // A bounded eligibility trace travels with the bite. Only the actual
 // digestive reaction supplies nutritional feedback.
 function trace(m,r){
  const e=m.active
  const rows=m.ambush.credit.filter(v=>v.prey===r.prey100)
  if(e&&e.prey===r.prey100)rows.unshift(e)
  if(rows.length)r.search104={rows:rows.map(v=>({kind:v.kind,x:v.x.slice()}))}
 }
 function digest(m,r,share,signal){
  r.search104.rows.forEach((v,i)=>adjust(m,v,signal,.65*share/(1+i)))
  m.lessons++
 }
 return {names,hatch,clear,erase,display,select,plan,finish,trace,digest}
})()
if(typeof module!=='undefined')module.exports=Ambush
