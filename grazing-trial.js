'use strict'
// Detached flume. Reset posture, hunger, pain and surroundings between
// swims. Only the learned gain can survive the reset.
const GrazingTrial=(()=>{
 const [P,S,B,L,H,D,T,G]=typeof module==='undefined'?
  [{pond,move},Sea,Body,Ledges,Hydro,Pain,Touch,Grazing]:
  ['pond','sea','body','ledges','hydro','pain','touch','grazing'].map(k=>require('./'+k))
 function pool(seed,n=8){
  const p=P.pond(seed,true,'deep','column',true,true,null,n),w={basins:[p]}
  S.enable(p);B.enable(p);L.enable(w);D.enable(w)
  p.ledges.walls=[];p.ledges.relief={forms:[]}
  p.currents=false;p.memory=true
  p.web={waste:0}
  p.sea.oxygen.fill(1)
  H.enable(w,true,true)
  G.enable(w)
  return p
 }
 // A short cruise in empty water. No algae, no rock and no feedback
 // from a landing. Keep only a resting copy of the fitted response.
 function cruise(pool,original,ticks=40,record=false){
  const p=structuredClone({...pool,cells:[original]})
  const c=p.cells[0],frames=[]
  p.film.mode='practice'
  p.film.beds=[];p.ledges.relief.forms=[]
  G.hatch(c)
  Object.assign(c,{age:210,temporal:{asleep:false},gut:{nausea:0},x:160,y:350,z:76,a:0,air:1,e:45})
  c.hydro.trim=c.z;c.body.pressure=B.pressure(c.z)
  for(let i=0;i<ticks;i++){
   p.t=i+1
   T.prepare(p);H.sense(p,c);D.tick(c)
   const a={turn:0,dive:0,thrust:[.48,.77,.41,.63][Math.floor(i/10)%4],targets:[],integration:{sky:{},next:{}}}
   L.motor(c,a)
   const speed=(1.25+3*c.g[0])*a.thrust
   L.rotate(c,a,speed);c.a+=c.yawRate
   H.move(p,c,a,speed,{x:0,y:0,z:0})
   c.age++
   if(record)frames.push({pitch:a.pitch,thrust:a.thrust,flow:c.hydro.flow.slice(),...c.graze.cruise})
  }
  const memory=G.practice.initial()
  if(c.graze.cruise){
   memory.weight=c.graze.cruise.weight
   memory.updates=c.graze.cruise.updates
  }
  return {memory,frames}
 }
 function water(terrain,point,surge,deflect){
  const flow={x:surge,y:0,z:0}
  if(deflect)L.relief.deflect(terrain,point,flow)
  return flow
 }
 function swim(pool,original,gain,mode,config={}){
  const {radius=58,y=0,z=76,offset=0,surge=0,record=false,train=false}=config
  const c=structuredClone(original)
  const form=[350,350,180,radius,55,155]
  const bed={x:350-(radius+2)*Math.sqrt(1-((z-180)/157)**2-(y/57)**2),y:350+y,z,face:0,next:0}
  const p={...pool,cells:[c],frozen:!train,film:{...pool.film,mode,beds:[bed]},
   ledges:{...pool.ledges,relief:{forms:[form]}},hydro:{...pool.hydro},web:{waste:0},
   physiology:{...pool.physiology},sea:{...pool.sea,algae:pool.sea.algae.slice(),demand:pool.sea.demand.slice(),debris:pool.sea.debris.slice()}}
  p.sea.algae[S.index(bed)]=1
  Object.assign(c,{age:210,temporal:{asleep:false},gut:{nausea:0},x:bed.x-58,y:bed.y+offset,z,a:0,vz:0,air:1,e:45,intakeWeb:0})
  c.hydro.trim=z;c.body.pressure=B.pressure(z);c.graze.gain=gain
  if(config.cruise)c.graze.cruise={...config.cruise}
  c.body.hunger=.62
  const frames=[]
  let drive,impact,peak=0,t=0
  const stop=config.stop??72
  for(;t<stop;t++){
   p.t=t+1
   T.prepare(p);H.sense(p,c);D.tick(c)
   const a={turn:0,dive:0,thrust:0,targets:[],range:80,meal:-1,integration:{sky:{},next:{}}}
   G.plan(p,c,a)
   // Diagnostic intervention on a copy. Reverse only the inferred drift.
   if(config.invert&&a.grazing?.track&&a.grazing.view.range<=28){
    a.grazing.drive=G.closing.command(a.grazing.base,-a.grazing.track.drift)
    a.thrust=a.grazing.drive*Math.max(.12,Math.cos(a.grazing.view.bearing))
   }
   if(a.grazing)drive=a.grazing.drive
   D.reflex(a,D.sense(p,c));L.motor(c,a)
   const flow=water(p.ledges.relief,c,surge,config.deflect)
   const track=a.grazing?.track
   const cue=record&&mode==='closing'?{view:a.grazing?.view,forward:c.hydro.flow[0],drift:track?.drift,
    count:track?.history.length,drive,base:a.grazing?.base}:null
   const speed=(1.25+3*c.g[0])*a.thrust
   L.rotate(c,a,speed);c.a+=c.yawRate
   H.move(p,c,a,speed,flow)
   c.age++
   peak=Math.max(peak,c.pain.levels[0])
   if(record)frames.push({cue,flow,x:c.x,y:c.y,z:c.z,a:c.a,pitch:c.pitch,command:[a.turn,a.thrust,a.dive,a.pitch],grazing:!!a.grazing,thrust:a.thrust,pain:c.pain.levels[0],pad:c.hydro.touch.raw[0]})
   if(c.rim.bumps){impact=t+1;break}
  }
  return {gain:c.graze.gain,lesson:c.graze.last,drive,bite:c.graze.bites,scattered:c.graze.scattered,
   tick:impact||stop,pain:peak,hit:+!!impact,...(record?{frames,form,bed}:{})}
 }
 return {pool,swim,cruise,water}
})()
if(typeof module!=='undefined')module.exports=GrazingTrial
