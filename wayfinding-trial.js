'use strict'
// Detached swims with the same body, sensory model and physical collision
// surfaces as the live sea. The finish line belongs only to the scorer.
const WayfindingTrial=(()=>{
 const [B,L,H,D,T,R,I,W,P,C]=typeof module==='undefined'?
  [Body,Ledges,Hydro,Pain,Touch,GrazingTrial,Imagination,Wayfinding,Places,Cognition]:
  ['body','ledges','hydro','pain','touch','grazing-trial','imagination','wayfinding','places','cognition'].map(k=>require('./'+k))
 // A warm-up in open water. Estimate speed from skin pressure and
 // turn response from the angular motion of a sustained turn.
 function practice(pool,original){
  const speed=3*R.cruise(pool,original).memory.weight
  const c=structuredClone(original)
  for(let t=0;t<8;t++)L.rotate(c,{turn:1,pitch:0,thrust:0},0)
  return {turn:Math.round(c.yawRate*128)/128,speed,steps:8}
 }
 function swim(pool,original,mode='plan',config={}){
  const {side=1,offset=12,size=31,heading=0,flow=0,record=false,limit=115,clear=false,course=null}=config
  const c=structuredClone(original),rock=[340,350+side*offset,180,23,size,174]
  const p={...pool,cells:[c],routes:true,forecast:true,reinforce:true,memory:true,
   navigation:{mode:'motion'},imagination:{mode:'full',seed:75},
   ledges:{...pool.ledges,relief:{forms:course?.forms??(clear?[]:[rock])}},hydro:{...pool.hydro},web:{waste:0},
   physiology:{...pool.physiology},sea:{...pool.sea,algae:pool.sea.algae.slice(),demand:pool.sea.demand.slice(),debris:pool.sea.debris.slice()}}
  delete p.film
  const start={x:270,y:350,z:76},goal={x:410,y:350,z:76}
  Object.assign(c,start,{a:heading,age:250,temporal:{asleep:false},gut:{nausea:0,full:0},vz:0,air:1,e:45})
  c.hydro.trim=c.z;c.body.pressure=B.pressure(c.z);c.body.hunger=.62
  c.experience=C.experience()
  Object.assign(c.experience.motion,config.practice??practice(pool,original))
  I.hatch(p,c);W.enable({basins:[p]},mode,course?.classroom);P.hatch(c)
  P.remember(c.places,0,'meal',c.body.pressure,[],1)
  // A single good memory to start. From here on, update it only with
  // rounded body motion. Do not correct it against the true finish.
  Object.assign(c.places.records[0],{front:140*Math.cos(heading),side:-140*Math.sin(heading)})
  const frames=[],survey=course?.survey?.(p,c)
  let entry=0,entered=null
  let arrived=false,t=0,first=0
  for(;t<limit;t++){
   p.t=250+t
   T.prepare(p);H.sense(p,c);D.tick(c)
   const route=P.recall(p,c,[],.65)
   const a={route,turn:0,dive:0,thrust:.45,targets:[],range:course?.sight?.(t)??course?.range??80,meal:-1,inputs:[0,0,0],
    integration:{sky:{hazard:false},next:{}},breath:c.body.breath}
   // Use the same pressure feedback as a remembered opening. No
   // controller sees the true target depth or vertical displacement.
   if(config.trim!==false){
    const vertical=150*(c.places.records[0].pressure-c.body.pressure)
    a.dive=Math.tanh(vertical/18-.55*c.body.change)
   }
   course?.before?.(c,t)
   I.plan(p,c,a,record)
   course?.after?.(a,t)
   if(!first&&a.journey?.offset)first=Math.sign(a.journey.offset)
   D.reflex(a,D.sense(p,c));L.motor(c,a)
   if(record)frames.push({x:c.x,y:c.y,z:c.z,a:c.a,q:a.journey,route,bumps:c.rim.bumps})
   if(course&&record)Object.assign(frames.at(-1),{pressure:c.body.pressure,motion:W.body(c),range:a.range,visibility:a.visibility,look:a.look,turn:a.turn,thrust:a.thrust})
   const speed=(1.25+3*c.g[0])*a.thrust
   L.rotate(c,a,speed);c.a+=c.yawRate
   H.move(p,c,a,speed,R.water(p.ledges.relief,c,flow,true))
   const u=Math.cos(c.a),v=Math.sin(c.a)
   if(course&&record)frames.at(-1).step=[c.yawRate,c.body.vx*u+c.body.vy*v,c.body.vy*u-c.body.vx*v]
   P.integrate(c.places,c.yawRate,c.body.vx*u+c.body.vy*v,c.body.vy*u-c.body.vx*v)
   if(course&&!entry&&c.x>=course.plane){entry=c.y<350?-1:1;entered=t+1}
   W.finish(p,c,a)
   c.age++
   arrived=Math.hypot(c.x-goal.x,c.y-goal.y,c.z-goal.z)<18
   if(arrived)break
  }
  if(record)frames.push({x:c.x,y:c.y,z:c.z,a:c.a,bumps:c.rim.bumps})
  course?.finish?.(c)
  return {arrived,ticks:Math.min(t+1,limit),bumps:c.rim.bumps,first,...p.imagination.travel,
   ...(course?{entry,entered,...(record?{survey}:{})}:{}),
   ...(record?{frames,rock:clear?null:rock,start,goal}:{})}
 }
 return {practice,swim}
})()
if(typeof module!=='undefined')module.exports=WayfindingTrial
