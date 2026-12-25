'use strict'
// Stream initial states, surroundings and independent browser trajectories.
// Reuse real column movement and contact geometry, including pressure lag.
const {setup}=require('./longevity-study.cjs'),P=require('./pond'),F=require('./hydro')
const H=require('./habitat'),K=require('./kelp'),B=require('./body')
const w=F.enable(H.ledges.enableBank(setup('overfall','long'))),p=w.basins[0]
const starts=[[100,200,70,0],[958,718,30,.68],[224,208,142,-1],[725,520,165,2],
 [112,520,119,0],[100,50,3,-2],[40,320,177,0],[431,305,135,0],
 ...p.ledges.walls.flatMap(b=>[[b.x-21,b.y,b.z-23,0],[b.x-22,b.y,b.z,.03]]),
 [400,630,85,.5],[66,73,88,-.3],[541,470,116,2.2],[101,208,36,1.2]]
const C=require('./column')
const state=c=>[c.x,c.y,c.z,c.a,c.body.vx,c.body.vy,c.vz,c.pitch,c.yawRate,c.roll,
 c.bank.rate,c.hydro.trim,c.body.pressure,c.body.change,...c.hydro.flow,c.age]
const rows=starts.map(([x,y,z,a],i)=>{
 const c=p.cells.filter(c=>!c.hunter)[i]
 Object.assign(c,{x,y,z,a,age:i%2?220:10})
 c.body.pressure=B.pressure(z);c.hydro.trim=z
 const traits=[c.g[0],c.g[2],c.diving[3],c.diving[1]]
 const start=state(c),steps=[]
 let skin=null
 for(let j=0;j<64;j++){
  p.t=j+100
  const flow=F.water(p,c),kelp=K.density(p,c)
  const sun=.6+.4*Math.cos(p.t*Math.PI/200)
  skin=F.receptors(skin,C.temperature(c,{t:p.t,hydro:{senses:true}}),sun*Math.exp(-c.z/75))
  const command=[j<8?0:Math.sin(.21*j+i),j<21?1:j<32?0:j<48?-.84:.62,
   j<8?(i===5?-1:i===4||i===6?1:0):Math.sin(.22*j),Math.cos(i+j*.12)]
  const pitch=.9*Math.sin(j*.13)
  const [turn,thrust,dive,bank]=command
  const ballast=i===14?.07:i===15?.035:0,stride=ballast?(i===14?.71:.78):1
  if(ballast){c.nest={load:0};p.nests={objects:[{stone:i===14}]}}
  P.move(c,{turn,thrust,dive,bank,pitch,stride},p)
  c.age++
  steps.push({skin:Object.values(skin),flow:[flow.x,flow.y,flow.z],kelp,command,pitch,ballast,stride,state:state(c)})
 }
 return {traits,start,steps}
})
console.log(JSON.stringify({rows,rocks:H.rocks,arches:p.ledges.walls.map(b=>[b.x,b.y,b.z])}))
