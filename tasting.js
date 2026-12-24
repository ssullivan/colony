'use strict'

// The coating and the food inside exchange compounds with the water at
// different rates. Only the mouth can measure the coating, at contact.
const Tasting=(()=>{
 const R=typeof module==='undefined'?Regions:require('./regions')
 const W=typeof module==='undefined'?(typeof Waters==='undefined'?null:Waters):require('./waters')
 const H=typeof module==='undefined'?Habitat:require('./habitat')
 const names={learn:'Learned taste',reflex:'Fixed taste reflex',sham:'Scrambled taste'}
 const fee=.45
 // Regional diets in the same order as Regions.nutrition. A useful
 // plankton can be bitter, and some toxic pearls are quite mild.
 const films=[[.42,.14,.72],[.33,.84,.19],[.23,.51,.31],[.26,.9,.56]]
 const ordinary=f=>f&&f.kind<3&&!f.hand&&!f.mineral&&f.bud==null&&f.sifted==null
 function coat(p,f){
  if(!ordinary(f))return
  const i=R.zone(f),type=R.sites[i][5],base=films[p.regions[i].state][(f.kind+type)%3]
  const target=p.waters?W.coating(p.waters,type,base):base
  f.film=f.film==null?target:f.film+(target-f.film)/[9,14,22][f.kind]
 }
 function reset(m){
  if(m.lessons)m.lessons=[]
  m.bins=Array.from({length:5},()=>({total:0,n:0}))
  m.recent=[null,null,null];m.log=[];m.lesson=null
 }
 function hatch(p,c){
  c.mouth={state:(p.tasting.seed^Math.imul(c.id,0xbb67ae85))>>>0}
  reset(c.mouth)
  if(p.waters)c.mouth.lessons=[]
 }
 function enable(w,mode='learn'){
  if(!Object.hasOwn(names,mode))throw Error('Unknown tasting mode')
  for(const p of w.basins){
   if(p.tasting)continue
   if(!p.fly)throw Error('Contact tasting requires the sparse brain')
   p.tasting={mode,since:p.t,seed:(p.state^0x72fdb09b)>>>0,samples:0,spit:0,skip:0,credit:0,flips:0}
   for(const f of p.food)coat(p,f)
   for(const c of p.cells)hatch(p,c)
  }
  return w
 }
 // One short-lived association per flavor. A fish may mistake a nearby
 // lookalike for a rejected morsel. No object identity or position.
 function approach(c,k,prior){
  const r=c.mouth.recent[k]
  if(!r)return prior
  const age=c.age-r.age
  if(r.spit&&age<24)return null
  return age>=100?prior:prior+.5*(1-age/100)*(r.score-prior)
 }
 function estimate(bin,b){
  return (1.5*(1-.5*b)+bin.total)/(1.5+bin.n)
 }
 function decide(prior,hunger,bins,b){
  const taste=estimate(bins[b],b)
  const score=.75*taste+.25*prior
  const threshold=-.06-.26*hunger
  return {taste,score,threshold,spit:score<threshold}
 }
 function draw(m){
  m.state=(Math.imul(1664525,m.state)+1013904223)>>>0
  return m.state/4294967296
 }
 function receptor(p,m,f){
  let film=f.film
  if(p.tasting.mode==='sham'){
   const menu=p.food.filter(ordinary)
   film=menu[Math.floor(draw(m)*menu.length)].film
  }else draw(m)
  return Math.max(0,Math.min(4,Math.round(4*(film+.38*(draw(m)-draw(m))))))
 }
 function contact(p,c,a){
  const m=c.mouth,s=p.tasting
  if(!p.memory){
   if(m.log.length||m.lesson)reset(m)
   return
  }
  if(a.meal<0||!p.reinforce||!p.context||!p.weather.diet)return
  const f=p.food[a.meal]
  if(!ordinary(f)||f.film==null||a.mouthPrior==null)return
  const prior=a.mouthPrior
  if(prior>.65){s.skip++;return}
  c.e-=fee;s.samples++
  const b=receptor(p,m,f),hunger=Math.max(0,c.body.hunger-.6*(a.hurt?.levels[7]??0))
  const choice=p.waters?W.decide(m.lessons,c.nose.sense[3],p.waters.mode,b,hunger,prior):
   decide(prior,hunger,m.bins,b)
  const reflex=.75*(1-.5*b)+.25*prior<choice.threshold
  if(reflex!==choice.spit)s.flips++
  const event={age:c.age,kind:f.kind,b,hunger,prior,reflex,...choice}
  m.log.unshift(event)
  if(m.log.length>6)m.log.pop()
  m.recent[f.kind]=event
  if(choice.spit){
   s.spit++
   // Eject loose food in a short jet. Anchored food stays on its patch.
   // Neither costs the patch stock or creates an internal gut packet.
   if(f.site==null&&f.ground==null)H.drift({currents:false},f,3,6*Math.cos(c.a),6*Math.sin(c.a))
   if(p.ledges)H.ledges.resolve(p.ledges,f,3)
   a.meal=-1
  }else{
   a.sample=b
   if(p.waters)a.odor=choice.odor
  }
 }
 function learn(p,c,r,share,signal){
  if(r.sample==null||p.tasting.mode==='reflex')return
  const m=c.mouth,bin=m.bins[r.sample]
  if(p.waters)W.learn(m,r,share,signal)
  bin.total+=signal*share;bin.n+=share
  p.tasting.credit+=share
  m.lesson={b:r.sample,kind:r.kind,age:c.age,lag:r.age,share,signal}
 }
 return {fee,names,enable,hatch,coat,ordinary,approach,estimate,decide,contact,learn}
})()
if(typeof module!=='undefined')module.exports=Tasting
