'use strict'
// A privileged observer inside a Node experiment. No field is added to
// live swimmers or inherited by the next generation.
const assert=require('node:assert/strict')
const {create}=require('./foresight-study.cjs')
const T=require('./passage'),D=require('./digestion'),C=require('./column')
const R=require('./regions'),K=require('./relearning'),H=require('./habitat')
const J=require('./integrated'),I=require('./imagination'),A=require('./changing')
const seeds=Array.from({length:24},(_,i)=>'offshore-'+String(i+1).padStart(2,'0'))
const feeds=['local','value','location','both','falseLocal','falseMap','arrival']
const modes=['native',...['combined','direct'].flatMap(k=>feeds.map(f=>k+'-'+f))]
const duration=600
const wrap=(d,w)=>d>w/2?d-w:d< -w/2?d+w:d
const clip=(x,lo=-1,hi=1)=>Math.max(lo,Math.min(hi,x))
const energy=f=>f.bud!=null?26:f.mineral?32:f.hand?22:f.payload
const pending=c=>c.gut.packets.reduce((v,f)=>v+f.value*(1-f.steps/D.absorption),0)
function random(seed){
 let n=seed>>>0
 return ()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296)
}
function shuffle(a,n){
 const draw=random(n)
 for(let j=a.length-1;j>0;j--){
  const k=Math.floor(draw()*(j+1))
  ;[a[k],a[j]]=[a[j],a[k]]
 }
 return a
}
// Exogenous chemistry, tides and drift do not depend on any swimmer.
// The projection is conditional on the particle remaining available.
function weather(w){
 const copy={open:w.open,since:w.since,basins:w.basins.map(p=>({
  basin:{...p.basin},regions:structuredClone(p.regions),currents:p.currents,
  anticipation:true,t:p.t,food:[]
 }))}
 const future=[]
 for(let t=0;t<=duration+500;t++){
  for(const p of copy.basins){p.t=t;if(t)R.tick(p)}
  future.push(copy.basins.map(p=>({...p,basin:{...p.basin},regions:p.regions.map(r=>({state:r.state}))})))
  T.tide(copy)
 }
 return future
}
function projection(clock){
 const cache=new WeakMap()
 return (p,f,delay)=>{
  if(!delay||f.bud!=null||f.mineral||f.hand)return energy(f)
  let memo=cache.get(f)
  if(!memo){
   memo={from:p.t,copy:{...f},values:[f.payload]}
   cache.set(f,memo)
  }
  const i=p.t+delay-memo.from
  while(memo.values.length<=i){
   const q=clock[memo.from+memo.values.length][p.basin.i]
   C.drift(q,memo.copy)
   K.condition(q,memo.copy)
   memo.values.push(memo.copy.payload)
  }
  return memo.values[i]
 }
}
function founders(w){
 return w.basins.flatMap(p=>shuffle(p.cells.filter(c=>!c.hunter),p.state^0x6a219831).slice(0,4))
}
function price(p,c,f,local){
 if(!local)return 16
 const v=D.estimate(p,c,f.mineral?3:f.kind)
 return v<-.34&&c.body.hunger<.87?-1:16+16*v
}
function travel(c,x,y,z){
 const h=Math.max(0,Math.hypot(x,y)-12)/(1.25+3*c.g[0])
 const v=Math.max(0,Math.abs(z)-10)/(.55+1.35*c.diving[3])
 return Math.ceil(Math.max(h,v))
}
function feed(p,c,a,mode,forecast,r){
 const map=['location','both','falseMap','arrival'].includes(mode)
 const informed=mode!=='location'&&mode!=='local'
 const list=[],cos=Math.cos(c.a),sin=Math.sin(c.a)
 const range=a.range
 for(const f of p.food){
  const x=wrap(f.x-c.x,960),y=wrap(f.y-c.y,720),z=f.z-c.z,d=x*x+y*y+z*z
  const local=d<range*range&&!H.blocked(c,x,y,x*x+y*y,z)
  if(!local&&!map)continue
  const dist=Math.sqrt(d),eta=d<256?0:travel(c,x,y,z)
  const v=!informed?price(p,c,f,local):mode==='arrival'?forecast(p,f,eta):energy(f)
  list.push({f,x,y,z,d,dist,eta,v,local})
 }
 if(!list.length)return
 if(mode.startsWith('false')){
  // Permute the exact same feed. A singleton cannot be permuted.
  // A random circular order reassigns each object's label to a
  // neighbor. Adding or losing one item only changes adjacent pairs.
  for(const item of list){
   if(!r.order.has(item.f))r.order.set(item.f,r.draw())
  }
  const ring=list.slice().sort((a,b)=>r.order.get(a.f)-r.order.get(b.f))
  const first=ring[0].v
  for(let i=0;i<ring.length;i++){
   const label=i+1<ring.length?ring[i+1].v:first
   if(ring[i].v!==label)r.shuffled++
   ring[i].v=label
  }
 }
 let pick,score=-Infinity,nearest=256,meal
 for(const item of list){
  const {v,d,eta}=item
  if(v<0)continue
  if(item.local&&d<nearest){meal=item;nearest=d}
  const gain=v-.18*eta
  if(gain>score||gain===score&&d<pick.d){pick=item;score=gain}
 }
 if(pick){
  const {x,y,z,d,dist,v}=pick
  const target={x,y,z,d,dist,side:(y*cos-x*sin)/Math.max(.001,dist),
   front:(x*cos+y*sin)/Math.max(.001,dist),strength:clip(1-dist/range,0,1),weight:1}
  if(!a.targets.length||a.targets[0].d!==d)r.redirects++
  a.targets.length=0;a.targets.push(target)
  r.directed++
  if(!pick.local)r.remote++
  if(!r.seen.has(pick.f))r.seen.set(pick.f,{t:p.t,v:energy(pick.f),eta:pick.eta,estimate:v})
 }else if(!a.route)a.targets.length=0
 a.meal=meal?p.food.indexOf(meal.f):-1
 return pick
}
function steer(c,a,o){
 const delta=wrap(Math.atan2(o.y,o.x)-c.a,2*Math.PI)
 a.turn=clip(delta/(.055+.38*c.g[2]))
 a.thrust=clip(Math.cos(delta)*Math.hypot(o.x,o.y)/18,.12,1)
 a.dive=clip((o.z-2*c.vz)/12)
 // Avoid updating a neural action as though it made the replacement command.
 delete a.policy;delete a.choice
}
function run(seed,mode,ticks=duration){
 assert(modes.includes(mode)&&ticks<=duration)
 const w=create(seed,'replay'),[controller,signal]=mode.split('-')
 const forecast=signal==='arrival'?projection(weather(w)):null
 const fish=new Map(founders(w).map(c=>[c,{id:c.id,start:c.e,seen:new WeakMap(),order:new WeakMap(),draw:random(w.basins[0].state^Math.imul(c.id,6619)),log:[],
  directed:0,redirects:0,remote:0,shuffled:0,steered:0,distress:0,lived:0,eggs:0,bites:0,harm:0,
  swallowed:0,absorbed:0}]))
 const picks=new WeakMap()
 const plan=J.plan,move=I.plan,swallow=D.swallow,digest=D.tick
 J.plan=(p,c,a,threat)=>{
  const r=fish.get(c)
  if(r&&!r.end&&signal&&c.gut.packets.length<D.capacity){
   const o=feed(p,c,a,signal,forecast,r)
   if(o&&controller==='direct')picks.set(a,o)
  }
  plan(p,c,a,threat)
 }
 I.plan=(p,c,a)=>{
  const o=picks.get(a)
  if(o&&!I.reason(c,a)){
   steer(c,a,o)
   fish.get(c).steered++
  }
  move(p,c,a)
  const r=fish.get(c)
  if(r&&a.meal>=0&&!a.integration.next.asleep){
   const f=p.food[a.meal],target=r.seen.get(f)
   if(target)r.log.push([p.t-target.t,target.v,energy(f),target.eta,target.estimate])
  }
 }
 D.swallow=(p,c,a,k,v)=>{
  const r=fish.get(c)
  if(r){r.swallowed+=v;r.bites++;if(v<0)r.harm++}
  swallow(p,c,a,k,v)
 }
 D.tick=(p,c)=>{
  const before=c.e
  digest(p,c)
  const r=fish.get(c)
  if(r)r.absorbed+=c.e-before
 }
 try{
  for(let t=1;t<=ticks;t++){
   T.advance(w)
   for(const [c,r] of fish){
    if(r.end)continue
    if(c.due===t+A.gestation)r.eggs++
    if(c.body.distress>.12)r.distress++
    r.lived++
    if(!w.basins.some(p=>p.cells.includes(c)))r.end=t
   }
  }
 }finally{J.plan=plan;I.plan=move;D.swallow=swallow;D.tick=digest}
 for(const [c,r] of fish){
  delete r.seen;delete r.draw;delete r.order
  r.alive=+!r.end
  r.balance=c.e
  r.gut=pending(c)
  r.packets=c.gut.packets.length
  assert(Math.abs(r.swallowed-r.absorbed-r.gut)<1e-6)
  r.net=r.balance-r.start+55*r.eggs
  r.retained=r.alive*(r.balance+r.gut)-r.start+55*r.eggs
 }
 return {seed,mode,ticks,fish:Array.from(fish.values())}
}
module.exports={run,modes,seeds,founders,feed,weather,projection,energy,travel,steer,duration}
