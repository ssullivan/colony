'use strict'
const assert=require('node:assert/strict')
const core=require('./pond')
const reef=require('./habitat')
const depth=require('./column')
const obs=require('./observatory')
const make=()=>core.pond('delta',true,'mixed','column',true,true)
const p=make(),c=p.cells[0]
assert(p.column&&p.regions)
assert.deepEqual([0,25,63,104,149,180].map(depth.band),[0,1,2,3,4,4])
assert.equal(p.field.length,3*depth.N)
assert(p.food.every(f=>f.z>=0&&f.z<=180))
p.cells=[c];p.supply=0;p.currents=false
Object.assign(c,{x:80,y:55,z:25,a:0})
p.food=[{x:80,y:55,z:100,kind:0}]
assert.equal(core.decide(p,c).meal,-1)
p.food[0].z=31
assert.equal(core.decide(p,c).meal,0)
const top={x:80,y:55,z:5},bottom={...top,z:173}
assert(depth.temperature(top)>depth.temperature(bottom))
assert(depth.light(p,top)>depth.light(p,bottom))
assert(depth.temperature({x:152,y:547,z:173})>depth.temperature(bottom))
assert.equal(depth.current(p,bottom),0)
assert(reef.clear({x:490,y:305,z:20},7))
assert(!reef.clear({x:490,y:305,z:155},7))
assert(!reef.blocked({x:420,y:305,z:20},140,0,140**2))
assert(reef.blocked({x:420,y:305,z:142},140,0,140**2))
depth.emit(p,top,[1,0,0],1)
const sample=o=>{const inputs=Array(12).fill(0);depth.sense(p,o,inputs);return inputs[9]}
assert.equal(sample(top),1)
assert.equal(sample(bottom),0)
depth.mix(p)
assert(sample({...top,z:30})>0)
assert.equal(sample(bottom),0)
for(let j=0;j<100;j++)depth.mix(p)
assert(p.field.every(v=>v>=0&&v<=1))
const shallow={...c,...top,air:.7},deep={...c,...bottom,air:.7}
depth.swim(p,shallow,{dive:0,thrust:.5})
depth.swim(p,deep,{dive:0,thrust:.5})
assert(shallow.air>.7&&deep.air<.7)
const prey={...c,id:99,hunter:false,z:100,age:300}
p.cells.push(prey)
p.predation=true;c.hunter=true
assert(!core.decide(p,c).victim)
prey.z=25
assert.equal(core.decide(p,c).victim,prey)
p.predation=false
const steering=mode=>{
 p.authority=mode
 const a={base:[-.4,.7],choice:{turn:.9,thrust:.2,index:3,key:9},hidden:[0,0],evade:false}
 depth.steer(p,c,a,{x:15,y:12},{x:12,y:0})
 return a
}
const neural=steering('neural'),planner=steering('planner'),evolved=steering('evolved')
assert.equal(neural.gate,0)
assert.equal(neural.choice.index,0)
assert(neural.turn!==-.4)
assert(Math.abs(planner.turn-.9)<1e-12)
assert(Math.abs(evolved.turn-(neural.turn*(1-c.diving[6])+.9*c.diving[6]))<1e-12)
const child={}
depth.hatch(p,child,c)
assert(child.z===c.z&&child.air===1&&child.vz===0)
assert.notDeepEqual(child.diving,c.diving)
assert(child.diving.every(x=>x>=0&&x<=1))
assert.notDeepEqual(child.fins,c.fins)
const live=make()
for(let i=0;i<350;i++)core.step(live)
const before=JSON.stringify(live)
for(const resident of live.cells)core.decide(live,resident,[])
assert(before===JSON.stringify(live))
const restored=JSON.parse(before)
for(let i=0;i<230;i++){core.step(live);core.step(restored)}
assert(JSON.stringify(live)===JSON.stringify(restored))
assert(live.cells.some(c=>c.gen>0))
assert(live.cells.every(c=>c.z>=3&&c.z<=177&&c.air>=0&&c.air<=1&&reef.clear(c,7)))
assert(live.history.every(day=>day.z>=0&&day.z<=180))
const pair=obs.create('delta','neural','classic','column')
obs.advance(pair,470)
assert.equal(pair[0].sky,pair[1].sky)
assert.equal(pair[0].tideState,pair[1].tideState)
assert.equal(pair[1].authority,'neural')
assert.deepEqual(pair[0].cells[0].diving.length,7)
const same=obs.create('sand','same','mixed','column')
obs.advance(same,250)
assert(JSON.stringify(same[0])===JSON.stringify(same[1]))
console.log('Depth, sight, feeding, predators, oxygen, diffusion, inherited fins, planner authority and replay passed')
