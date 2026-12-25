'use strict'
// A remembered meal in the old fork flume. Survey once, then approach
// in murk. Only the observer has the destination and scoring plane.
const G=require('./grazing-trial'),T=require('./wayfinding-trial'),F=require('./fork-trial')
const H=require('./hydro'),B=require('./body'),L=require('./ledges'),P=require('./places')
const Pain=require('./pain'),Touch=require('./touch'),C=require('./cognition')
const D=require('./deliberation'),W=require('./wayfinding'),R=require('./reef-map'),loop=require('./loop-brain')
function swim(pool,original,practice,mode,{side=1,size=0,heading=0,limit=130,record=false,course='fork'}={}){
 const c=structuredClone(original)
 const forms=course==='fork'?F.layout(side,size):course==='clear'?[]:[[304,350+side*8,180,25,29,174]]
 const p={...pool,cells:[c],memory:true,forecast:true,reinforce:true,routes:true,navigation:{mode:'motion',trail:true},
  hydro:{...pool.hydro},web:{waste:0},ledges:{...pool.ledges,relief:{forms}},physiology:{...pool.physiology},
  sea:{...pool.sea,algae:pool.sea.algae.slice(),demand:pool.sea.demand.slice(),debris:pool.sea.debris.slice()}}
 delete p.film
 Object.assign(c,{age:250,temporal:{asleep:false},gut:{nausea:0,full:0},x:270,y:350,z:76,vz:0,a:heading,air:1,e:45})
 c.body.pressure=B.pressure(76);c.hydro.trim=76;c.body.hunger=.62
 c.experience=C.experience();Object.assign(c.experience.motion,practice)
 H.optic.enable({basins:[p]},'split')
 loop.hatch(c,null,null,'trained')
 D.hatch(c,mode==='swap'||mode==='map'?'planning':mode)
 P.hatch(c)
 P.remember(c.places,0,'meal',c.body.pressure,[],1)
 const goal=c.places.records[0]
 Object.assign(goal,{front:140*Math.cos(heading),side:-140*Math.sin(heading)})
 const m=c.deliberation.planning
 if(m){
  const scene=mode==='swap'?{...p,ledges:{...p.ledges,relief:{forms:F.layout(-side,size)}}}:p
  m.map=R.merge([],W.sense(scene,c,80),80,c.body.pressure)
 }
 const frames=[]
 let arrived=false,entry=0,away=0,t=0,back=0
 const distance=()=>Math.hypot(410-c.x,350-c.y,76-c.z)
 for(;t<limit&&!arrived;t++){
  p.t=250+t
  Touch.prepare(p);H.sense(p,c);Pain.tick(c)
  const vertical=150*(goal.pressure-c.body.pressure)
  const route={...goal,vertical,distance:Math.hypot(goal.front,goal.side,vertical),confidence:.7}
  const a={route,turn:Math.tanh(3*Math.atan2(goal.side,goal.front)),dive:Math.tanh(vertical/18-.55*c.body.change),
   thrust:.8,targets:[],range:28,meal:-1,inputs:Array(12).fill(0),integration:{sky:{},next:{}},hurt:Pain.sense(p,c)}
  P.guide(c,route,a.inputs,a.targets)
  Pain.reflex(a,a.hurt);L.motor(c,a)
  if(mode==='map'){
   m.map=R.merge(m.map,W.sense(p,c,a.range),a.range,c.body.pressure)
   if(!a.withdraw){
    const q=R.choose(W.body(c),goal,m.map,false,null,true)
    a.turn=q.turn;a.thrust=q.thrust
   }
  }else D.plan(p,c,a)
  loop.commit(p,c,a);D.commit(p,c,a)
  const pick=a.review102?.selected
  if(record)frames.push([c.x,c.y,c.z,c.a,pick?.name??(mode==='map'?'Map':'Reflex'),c.rim.bumps])
  const d=distance()
  const speed=(1.25+3*c.g[0])*a.thrust
  L.rotate(c,a,speed);c.a+=c.yawRate
  H.move(p,c,a,speed,G.water(p.ledges.relief,c,0,true))
  P.integrate(c.places,a.strideCue.turn,a.strideCue.front,a.strideCue.side)
  D.moved(c,a);loop.progress(c,a);loop.carry(p,c,a)
  if(distance()>d+.05)away++
  if(pick?.m.thrust<0&&distance()>d+.05)back++
  if(!entry&&c.x>=301)entry=c.y<350?-1:1
  c.age++
  arrived=distance()<18
 }
 if(record)frames.push([c.x,c.y,c.z,c.a,arrived?'Arrived':'Time',c.rim.bumps])
 return {arrived,clean:arrived&&!c.rim.bumps,correct:entry===-side,bumps:c.rim.bumps,ticks:t,away,back,
  choices:m?.choices??0,detours:m?.detours??0,...(record?{frames,forms}:{})}
}
module.exports={swim,pool:G.pool,practice:T.practice}
