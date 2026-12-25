'use strict'

// Keep the environmental clock independent of reproduction and brain draws.
const Changing=(()=>{
 const regions=typeof module==='undefined'?Regions:require('./regions.js')
 const rules=typeof module==='undefined'?Adaptation:require('./adaptation.js')
 const habitat=typeof module==='undefined'?Habitat:require('./habitat.js')
 const profiles={control:'Clear water',night:'Nightfall',diet:'Shifting diet',bloom:'Tidal blooms',changing:'Changing world'}
 const foods=['Plankton','Amber','Pearl']
 const gestation=75,maturity=180,elder=4000,lifespan=6000
 function stage(c,old=elder){return c.due?'Gestating':c.age<maturity?'Juvenile':c.age<old?'Adult':'Elder'}
 function conditions(p){
  const all=p.regime==='changing'
  const tide=all||p.regime==='bloom',diet=all||p.regime==='diet'||!!p.regions
  const phase=p.t%400,cycle=Math.floor(p.t/400)
  const light=(all||p.regions||p.regime==='night') ? .6+.4*Math.cos(phase*Math.PI/200):1
  return {light:light*(p.basin?.sun??1),diet,values:diet?(Math.floor(p.t/500)%2?[22,-6,38]:[22,38,-6]):[23],
   patch:tide?(cycle+1)%4:-1,phase,flash:tide&&phase<50,bloom:tide&&phase>=100&&phase<180}
 }
 function range(p,c){
  const reach=32+128*c.g[1]
  return p.regime?Math.max(12,reach*p.weather.light*(p.regions?regions.sites[regions.zone(c)][4]:1)):reach
 }
 function mark(p,f){
  const u=draw(p)
  f.kind=u<.54?0:u<.77?1:2
 }
 function draw(p){
  p.sky=(Math.imul(p.sky,1664525)+1013904223)>>>0
  return p.sky/4294967296
 }
 function enable(p,regime){
  p.regime=regime
  p.sky=(p.state^0xa54ff53a)>>>0
  if(regime==='intelligence'||regime==='column')regions.init(p)
  p.weather=conditions(p)
  for(const f of p.food)if(f.kind==null)mark(p,f)
 }
 // Experience belongs to the individual. An old aversion fades, so a
 // swimmer can sample the same species again after the tide has changed.
 function taste(c,f,t){return rules.recall(c,f.kind,t)}
 function eat(p,c,f){
  if(p.regions)return regions.eat(p,c,f)
  if(!p.regime)return 23
  const value=p.weather.values[p.weather.diet?f.kind:0]
  if(p.weather.diet&&p.reinforce){
   rules.learn(c,f.kind,value,p.t)
  }
  return value
 }
 // Only the flash is visible. Its bearing enters the food receptors at low
 // strength when they are free. The patch cannot be eaten or tracked by ID.
 function cue(p,c,range,inputs,targets,contacts,place){
  const [x,y]=place?[place.x,place.y]:habitat.patches[p.weather.patch]
  const dx=x-c.x,dy=y-c.y,z=place?.z==null?0:place.z-(c.body?180*c.body.pressure:c.z),d=dx*dx+dy*dy+z*z
  if(!place&&(d>=range*range||habitat.blocked(c,dx,dy,d)))return
  const dist=Math.sqrt(d),cos=Math.cos(c.a),sin=Math.sin(c.a)
  const side=(dy*cos-dx*sin)/Math.max(.001,dist),front=(dx*cos+dy*sin)/Math.max(.001,dist)
  const strength=.45*(1-dist/range)
  inputs[0]=strength*(1-side)/2
  inputs[1]=strength*Math.max(0,front)
  inputs[2]=strength*(1+side)/2
  const signal={x:dx,y:dy,z,d,dist,side,front,strength,weight:1,cue:true,route:!!place}
  targets?.push(signal)
  contacts?.push(signal)
 }
 return {profiles,foods,gestation,maturity,elder,lifespan,stage,conditions,range,mark,draw,enable,taste,eat,cue}
})()
if(typeof module!=='undefined')module.exports=Changing
