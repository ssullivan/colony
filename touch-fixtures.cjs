'use strict'
const W=require('./tank-width'),H=require('./habitat'),F=require('./hydro'),B=require('./body')
const P=require('./pond'),C=require('./column')
const w=require('./expanse-check.cjs').start('long',false,'parity',true)
H.ledges.enableBank(w)
const p=w.basins[1],r=p.ledges.relief,wall=p.ledges.walls[0]
p.anticipation=false;p.basin.flow=p.basin.branch.flow=0
p.forest=null;p.sea.transmission.fill(1)
const starts=[[W-4,380,30,0],[6,381,32,-.2],[88,194,109,-.7],[113,194,8,3],
 [wall.x-20,wall.y,wall.z+28,0],[wall.x-14,wall.y,wall.z,.2],[W-1,460,115,0],
 [100,290,3,.4],[720,280,177,2],[660,420,93,1],[660,420,93,2],[111,483,141,2]]
const state=c=>[c.x,c.y,c.z,c.a,c.body.vx,c.body.vy,c.vz,c.pitch,c.yawRate,c.roll,
 c.bank.rate,c.hydro.trim,c.body.pressure,c.body.change,...c.hydro.flow,c.age]
p.cells=p.cells.slice(0,starts.length)
p.nests.objects=[{stone:true},{stone:false}]
const init=starts.map(([x,y,z,a],i)=>{
 const c=p.cells[i]
 Object.assign(c,{x,y,z,a,age:i%2?23:200,roll:.65*Math.sin(i),pitch:.4*Math.cos(i)})
 c.hydro.trim=z;c.body.pressure=B.pressure(z)
 c.g[0]=c.g[2]=c.diving[1]=c.diving[3]=.5
 c.nest.load=i<2?i:null
 return state(c)
})
const steps=[]
for(let j=0;j<24;j++){
 p.t=100+j;p.weather.light=.6+.4*Math.cos(p.t*Math.PI/200)
 F.touch.prepare(p)
 steps.push(p.cells.map((c,i)=>{
  const v=F.water(p,c),temp=C.temperature(c,p),light=C.light(p,c)
  const skin=F.receptors(null,temp,light)
  const cmd=[.3*Math.sin(j+i),j<10?1:-.3,.6*Math.cos(j+i),Math.cos(i+j*.1)]
  const [turn,thrust,dive,bank]=cmd
  P.move(c,{turn,thrust,dive,bank,pitch:0},p)
  c.age++
  return {cmd,skin:Object.values(skin),flow:[v.x,v.y,v.z],state:state(c),pads:c.hydro.touch.signal.slice(),
   raw:c.hydro.touch.raw.slice(),adapt:c.hydro.touch.adapt.slice()}
 }))
}
console.log(JSON.stringify({W,init,steps,ids:p.cells.map(c=>c.id),rocks:H.rocks,forms:r.forms,arches:p.ledges.walls.map(b=>[b.x,b.y,b.z])}))
