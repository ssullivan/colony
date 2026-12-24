'use strict'

// Isolate vertical route choice. Match the real body's buoyancy, thrust,
// pitch, drag, fin authority, oxygen and the local currents. An imposed
// approach heading replaces horizontal foraging in every condition.
const LedgeTrial=(()=>{
 const L=typeof module==='undefined'?Ledges:require('./ledges')
 const B=typeof module==='undefined'?Body:require('./body')
 const moveBody=typeof module==='undefined'?move:require('./pond').move
 const limit=105
 function lane(pool,original,wall,depth,mode,memory,trace=false){
  const sys={walls:[wall],mode:mode==='reactive'?'reactive':'recall',looks:0,recalls:0,reverse:0,bumps:0}
  const p={t:pool.t,ledges:sys,column:true,currents:pool.currents,basin:pool.basin,
   regions:pool.regions,anticipation:pool.anticipation,physiology:{pumping:0,strain:0,ticks:0},
   sea:{oxygen:pool.sea.oxygen,demand:[],respiration:0},routes:true,memory:true,reinforce:true,frozen:mode!=='practice'}
  p.sea.demand=Array(pool.sea.oxygen.length).fill(0)
  const c={id:original.id,g:original.g,diving:original.diving,e:85,a:0,age:0,air:1,
   x:wall.x-90,y:wall.y,z:depth,vz:0,body:{pressure:B.pressure(depth),change:0,vx:0,vy:0,breath:0,hunger:.28,phase:0,distress:0}}
  L.hatch(c)
  if(original.rim)c.rim.genes=original.rim.genes
  if(memory)c.rim.memory=memory.slice()
  const path=[]
  let done=false,steps=0
  for(;steps<limit&&!done;){
   const a={turn:0,thrust:.78,dive:0,range:80}
   L.plan(p,c,a)
   L.motor(c,a)
   if(trace)path.push([c.x-wall.x,c.z,c.pitch,a.thrust,!!a.rim?.recall])
   p.t++;steps++
   moveBody(c,a,p)
   c.e-=.45*(.09+.18*c.g[0]**2*(.35+.65*a.thrust**2)+.13*c.g[1]**2+.075*c.g[2]**2)
   if(c.x>wall.x+L.half+7){
    done=Math.abs(c.z-wall.z)<=L.lip-7+.001&&Math.abs(c.y-wall.y)<=L.opening-7
    if(!done)break
   }
  }
  return {done,steps:done?steps:limit,cost:85-c.e,bumps:c.rim.bumps,reverse:c.rim.reverse,
   recalled:c.rim.recalls,learned:c.rim.memory[wall.band],path}
 }
 function train(p,c,walls){
  return walls.map(w=>lane(p,c,w,w.z+4,'practice').learned)
 }
 function compare(p,c,walls,band,depth,trace=false,trained=train(p,c,walls)){
  const w=walls[band]
  return ['reactive','recall','swapped'].map(mode=>lane(p,c,w,depth,mode,
   mode==='swapped'?trained.slice().reverse():trained,trace))
 }
 return {train,compare,lane,limit}
})()
if(typeof module!=='undefined')module.exports=LedgeTrial
