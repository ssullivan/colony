'use strict'

// Only the environment and the observer read the hidden chemistry. The
// controller can use location, weather signals and its own past meals.
const Regions=(()=>{
 const lakeWidth=typeof module==='undefined'?TankWidth:require('./tank-width')
 const habitat=typeof module==='undefined'?Habitat:require('./habitat.js')
 const memory=typeof module==='undefined'?Adaptation:require('./adaptation.js')
 const states=['Spring bloom','Algal invasion','Nutrient collapse','Toxic bloom']
 const values=[[8,38,-12],[5,-16,42],[30,6,8],[12,-24,-18]]
 const sites=[
  ['Coral reef',230,215,'#f8a691',1,0],
  ['Open water',460,156,'#8ae4cf',1.12,1],
  ['Salt marsh',727,220,'#c6e781',1,2],
  ['Deep trench',215,528,'#a6b6ff',.56,1],
  ['Tidal channel',518,545,'#74d8fa',.93,2],
  ['Nursery lagoon',747,508,'#ffd58a',1,0]
 ]
 for(const site of sites)site[1]*=lakeWidth/960
 const capacity=20,warning=65
 const founder={trust:.85,delay:190}
 // Keep the matched assays fixed. In the live world only these parameters
 // can change at birth. No learned locations or values are copied.
 function inherit(p,c){
  const rule=c.strategy||founder
  if(!p.adapt)return rule
  p.strategyState??=(p.state^0x72bdf49d)>>>0
  const stream={rng:p.strategyState}
  const change=()=>draw(stream)<.35?draw(stream)-draw(stream):0
  const trust=Math.max(0,Math.min(1,rule.trust+.32*change()))
  const delay=Math.max(60,Math.min(600,Math.round(rule.delay+140*change())))
  p.strategyState=stream.rng
  return {trust:Math.round(trust*100)/100,delay}
 }
 const zone=o=>Math.floor(3*o.x/lakeWidth)+3*Math.floor(o.y/360)
 const cueName=code=>(code&1?'Warm':'Cool')+' · '+(code&2?'high':'low')+' pressure'
 function draw(r){
  r.rng=(Math.imul(r.rng,1664525)+1013904223)>>>0
  return r.rng/4294967296
 }
 function schedule(r,t){
  r.next=(r.state+1+Math.floor(3*draw(r)))%4
  r.at=t+270+Math.floor(211*draw(r))
  // Every region has its own stable relationship between signals and food.
  r.forecast=(r.next^r.mask)
  if(draw(r)>=.8)r.forecast=(r.forecast+1+Math.floor(draw(r)*3))%4
 }
 function init(p){
  p.regions=sites.map((site,i)=>{
   const r={rng:(p.state^Math.imul(i+1,0x9e3779b1))>>>0,mask:[0,1,3,2,0,2][i],
    state:i%4,stock:capacity,until:0,since:p.t,cycles:0}
   r.signal=r.state^r.mask
   schedule(r,p.t)
   return r
  })
  p.routes=true
  p.context=true
  for(const f of p.food)f.expires=p.t+120+Math.floor(220*draw(p.regions[zone(f)]))
 }
 function tick(p){
  for(const r of p.regions){
   if(r.until&&p.t>=r.until){r.stock=capacity;r.until=0}
   if(p.t>=r.at-warning)r.signal=r.forecast
   if(p.t>=r.at){
    r.state=r.next;r.since=p.t;r.cycles++
    schedule(r,p.t)
   }
  }
  for(let i=p.food.length-1;i>=0;i--)if(p.food[i].bud==null&&p.food[i].expires<=p.t){
   if(p.web)(typeof module==='undefined'?FoodWeb:require('./food-web')).expire(p,p.food[i])
   p.food.splice(i,1)
  }
 }
 function nutrition(p,i,kind){
  return values[p.regions[i].state][(kind+sites[i][5])%3]
 }
 // Consume all site and placement draws even if the patch is resting.
 // The independent weather streams never depend on population or harvest.
 function spawn(p,draw){
  const i=Math.floor(draw(p)*6),r=p.regions[i]
  const local=draw(p)<.57,u=draw(p),v=draw(p),kind=Math.floor(draw(p)*3)
  const pending=p.grounds?.pending||0
  if(p.food.length+pending>=280&&(!p.forest?.garden||p.food.filter(f=>f.bud==null).length+pending>=280))return
  let f
  if(local){
   if(!r.stock)return
   let n=0
   for(const food of p.food)if(food.site===i)n++
   if(n>=Math.min(11,r.stock))return
   const [,x,y]=sites[i],angle=u*2*Math.PI,radius=51*Math.sqrt(v)
   f={x:x+radius*Math.cos(angle),y:y+radius*Math.sin(angle),site:i}
  }else f={x:u*lakeWidth,y:v*720}
  f.kind=kind
  f.expires=p.t+245
  habitat.relocate(f,3)
  p.food.push(f)
  return f
 }
 function sense(p,c,inputs){
  const signal=p.regions[zone(c)].signal
  if(signal&1)inputs[9]+=.32*(1-inputs[9])
  if(signal&2)inputs[10]+=.32*(1-inputs[10])
 }
 // In the kelp world, condition tastes on a pressure band and
 // perceived weather instead of a perfect region identifier.
 function context(p,c,i){
  return p.navigation?Math.min(5,Math.floor(c.body.pressure*6)):i
 }
 function estimate(p,c,kind){
  if(!p.reinforce||p.frozen)return 0
  const i=zone(c),signal=p.regions[i].signal
  const recent=memory.recall(c,kind,p.t)
  if(!p.context)return recent
  const prior=(p.navigation?c.pressureNotes:c.notes)?.[context(p,c,i)*12+signal*3+kind]
  if(!prior)return recent
  // Reuse earlier encounters with this place and signal, gradually
  // discounting them over several local cycles.
  const weight=(c.strategy||founder).trust*Math.max(0,1-(p.t-prior.t)/3200)
  return recent*(1-weight)+weight*(prior.value-22)/16
 }
 function eat(p,c,f){
  const i=zone(c),r=p.regions[i],value=f.hand?22:f.payload??nutrition(p,i,f.kind)
  if(f.site!=null){
   const patch=p.regions[f.site]
   if(--patch.stock===0)patch.until=p.t+180+15*f.site
  }
  if(f.hand||p.digestion)return value
  if(p.assay)measure(p,c,i,f.kind,value)
  if(!p.reinforce||p.frozen)return value
  if(p.context){
   const key=context(p,c,i)*12+r.signal*3+f.kind
   const notes=p.navigation?(c.pressureNotes??={}):(c.notes??={})
   const prior=notes[key]?.value??22
   notes[key]={t:p.t,value:prior+(c.rule?.rate??1)*(value-prior)}
  }
  memory.learn(c,f.kind,value,p.t)
  if(!p.navigation&&f.site!=null&&p.routes&&p.memory){
   const map=c.sites??={}
   if(value>=20)map[f.site]={x:f.x,y:f.y,z:c.body?180*c.body.pressure:f.z,t:p.t}
   if(value<0)delete map[f.site]
  }
  return value
 }
 function destination(p,c){
  if(!p.routes||!c.sites||!p.memory||!p.reinforce||p.frozen)return
  let best=320**2,place
  for(const site of Object.values(c.sites)){
   const age=p.t-site.t
   if(age<(c.strategy||founder).delay||age>930)continue
   const d=(site.x-c.x)**2+(site.y-c.y)**2+(p.column?(site.z-(c.body?180*c.body.pressure:c.z))**2:0)
   if(d<best&&d>18**2){best=d;place=site}
  }
  return place
 }
 function arrive(p,c){
  if(!p.memory||!p.routes||!c.sites)return
  for(const k in c.sites){
   const s=c.sites[k]
   if(p.t-s.t>930||(p.t-s.t>=(c.strategy||founder).delay&&(s.x-c.x)**2+(s.y-c.y)**2+(p.column?(s.z-(c.body?180*c.body.pressure:c.z))**2:0)<=18**2))delete c.sites[k]
  }
 }
 // Observer-only bookkeeping. These counters never enter the policy.
 function measure(p,c,i,kind,value){
  const m=p.assay,signal=p.regions[i].signal
  const log=c.log??={visits:{},contexts:{},meals:0,streak:0}
  const visit=log.visits[i],key=i*12+signal*3+kind
  const previous=log.contexts[key],safe=Number(value>0)
  m.intake+=value;m.meals++;m.safe+=safe
  m.error+=Math.abs(value-(22+16*estimate(p,c,kind)))
  if(log.meals&&!visit){m.newRegion++;m.transfer+=safe}
  if(visit&&visit.cycle!==p.regions[i].cycles){m.flips++;m.recovered+=safe}
  if(previous!=null&&p.t-previous>=200){m.returns++;m.retained+=safe}
  log.visits[i]={cycle:p.regions[i].cycles}
  log.contexts[key]=p.t
  log.meals++
  log.streak=safe?log.streak+1:0
  if(log.streak===2&&!log.solved){log.solved=true;m.solved++;m.attempts+=log.meals}
 }
 return {sites,states,inherit,founder,capacity,warning,zone,cueName,init,tick,nutrition,spawn,sense,estimate,eat,destination,arrive}
})()
if(typeof module!=='undefined')module.exports=Regions
