'use strict'

// The coating and the food inside exchange compounds with the water at
// different rates. Only the mouth can measure the coating, at contact.
const Tasting=(()=>{
 const flavor=typeof module==='undefined'?Flavor:require('./flavor')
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
 // Displays live outside the animal, including when a pond is saved.
 const observations=new WeakMap()
 function view(m){
  if(!observations.has(m))observations.set(m,{log:[],lesson:null})
  return observations.get(m)
 }
 function reset(m){
  m.contact=flavor.weights(2)
  m.fast=flavor.weights(3);m.at=null
  if(m.coating)m.coating=W.weights()
  observations.delete(m)
 }
 function hatch(p,c){
  c.mouth={state:(p.tasting.seed^Math.imul(c.id,0xbb67ae85))>>>0}
  reset(c.mouth)
  if(p.waters)c.mouth.coating=W.weights()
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
 // Fast synapses briefly inhibit a rejected flavor, then bias approach.
 // One clock for the whole layer. Reading it never changes the weights.
 const fade=(m,age)=>Math.exp(-.03*(age-m.at))
 function imprint(m,k,age,score,spit){
  const f=fade(m,age)
  for(const row of m.fast)for(let j=0;j<row.length;j++)row[j]*=f
  m.at=age
  flavor.train(m.fast,k,1,1)
  flavor.train(m.fast,k,score,1,1)
  flavor.train(m.fast,k,+spit,1,2)
 }
 function approach(c,k,prior){
  const m=c.mouth,f=fade(m,c.age)
  const confidence=flavor.read(m.fast,k)*f
  if(confidence<.05)return prior
  if(flavor.read(m.fast,k,2)*f>.49)return null
  return prior+.5*(flavor.read(m.fast,k,1)*f-confidence*prior)
 }
 const evidence=(w,b)=>Math.max(0,flavor.read(w,b))
 function estimate(w,b){
  return (1.5*(1-.5*b)+flavor.read(w,b,1))/(1.5+evidence(w,b))
 }
 function decide(prior,hunger,w,b){
  const taste=estimate(w,b)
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
   if(m.at!=null)reset(m)
   return
  }
  if(a.meal<0||!p.reinforce||!p.context||!p.weather.diet)return
  const f=p.food[a.meal]
  if(!ordinary(f)||f.film==null||a.mouthPrior==null)return
  const prior=a.mouthPrior
  if(prior>.65){s.skip++;return}
  c.e-=fee;s.samples++
  const b=receptor(p,m,f),hunger=Math.max(0,c.body.hunger-.6*(a.hurt?.levels[7]??0))
  const choice=p.waters?W.decide(m.coating,c.nose.sense[3],p.waters.mode,b,hunger,prior):
   decide(prior,hunger,m.contact,b)
  const reflex=.75*(1-.5*b)+.25*prior<choice.threshold
  if(reflex!==choice.spit)s.flips++
  const event={age:c.age,kind:f.kind,b,hunger,prior,reflex,...choice}
  const {log}=view(m)
  log.unshift(event)
  if(log.length>6)log.pop()
  imprint(m,f.kind,c.age,choice.score,choice.spit)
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
  const m=c.mouth
  if(p.waters)W.learn(m,r,share,signal)
  flavor.add(m.contact,r.sample,share)
  flavor.add(m.contact,r.sample,signal*share,1)
  m.at??=c.age
  p.tasting.credit+=share
  view(m).lesson={b:r.sample,kind:r.kind,age:c.age,lag:r.age,share,signal}
 }
 return {displayLog:observations,last:c=>observations.get(c.mouth)?.log[0],view,evidence,fee,names,enable,hatch,coat,ordinary,approach,estimate,decide,contact,learn}
})()
if(typeof module!=='undefined')module.exports=Tasting
