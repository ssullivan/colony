'use strict'
// Export the same ellipsoids used in a new Combined sea to the torch engine.
const seed=process.argv[2]||'delta'
const {setup}=require('./coast-study.cjs'),L=require('./ledges'),R=require('./relief')
const w=setup(seed)
const rows=w.basins.map(p=>{
 const {walls,relief}=p.ledges
 L.erode(p.ledges)
 const samples=[]
 for(const wall of walls)for(const dz of [0,-30,38])for(const dx of [-23,-12,7,17,27]){
  const start=[wall.x+dx,wall.y+6,wall.z+dz]
  const o={x:start[0],y:start[1],z:start[2],body:{vx:.62,vy:-.31},vz:.44}
  const flow={x:.62,y:-.31,z:.44}
  R.deflect(relief,o,flow)
  L.resolve(p.ledges,o,7)
  samples.push({start,flow:[flow.x,flow.y,flow.z],end:[o.x,o.y,o.z,o.body.vx,o.body.vy,o.vz]})
 }
 return {name:p.basin.name,forms:relief.forms,samples}
})
console.log(JSON.stringify(rows))
