'use strict'
const assert=require('node:assert/strict')
const {pond,decide,move,step,WEIGHTS,setPredation}=require('./pond.js')
const {run,modes}=require('./trials.js')
const {learn,forecast}=require('./cognition.js')
const c={x:3,y:120,a:0,g:[.5,.5,.5],e:60,brain:Array(WEIGHTS).fill(0),memory:Array(5).fill(0)}
const scene={attention:true,forecast:true,reinforce:true,cells:[c],food:[
 {x:949,y:120},{x:42,y:120},{x:55,y:116},{x:62,y:132},{x:68,y:120}
]}
const observed=decide(scene,c,[])
assert.equal(observed.targets.length,4)
assert.equal(observed.targets[0].x,-14)
assert(Math.abs(observed.targets.reduce((s,t)=>s+t.weight,0)-1)<1e-10)
assert(!c.experience)
// A preferred distant contact must not steal a meal in physical reach.
scene.food=[{x:955,y:120},{x:13,y:120}]
const close=decide(scene,c)
assert.equal(close.meal,0)
assert(close.targets[1].weight>close.targets[0].weight)
const solitary={...scene,food:scene.food.slice(0,1)}
assert.deepEqual(decide(solitary,c).inputs,decide({...solitary,attention:false},c).inputs)

// Motion is estimated from observed transitions, including across the seam.
c.x=959
for(let i=0;i<100;i++){
 const {x,y,a}=c
 const action={turn:.9,thrust:.7}
 move(c,action)
 learn(scene,c,action,x,y,a,960,720)
}
const m=c.experience.motion
assert(Math.abs(m.turn-.245)<.005)
assert(Math.abs(m.speed-2.75)<.1)
assert(m.error<.1)
const projected=forecast(m,c,.4,.8)
const copy=structuredClone(c)
for(let i=0;i<12;i++)move(copy,{turn:i<6 ? .4 : 0,thrust:.8})
assert(Math.abs(Math.hypot(projected.x,projected.y)-Math.hypot(copy.x-c.x,copy.y-c.y))<1)

// The same location can be food or a hazard. The two use distinct values.
const grazer={...c,x:40,y:40,a:0,age:50,experience:undefined}
const predator={...c,x:80,y:40,hunter:true}
const danger={...scene,food:[],predation:true,cells:[grazer,predator]}
const lines=[]
const escape=decide(danger,grazer,lines)
assert.equal(escape.evade,true)
assert.equal(lines[0].food,false)
assert(escape.choice.key>=48)
learn(danger,grazer,escape,41,40,0,960,720)
assert(grazer.experience.values[escape.choice.key]>0)
assert(grazer.experience.visits.slice(0,48).every(n=>n===0))
predator.x=125
assert(!decide(danger,grazer).evade)

const p=pond('glass',true)
setPredation(p,true)
for(let i=0;i<250;i++)step(p)
const learner=p.cells.find(cell=>cell.experience?.updates>0)
assert(learner)
const stored=JSON.stringify(p)
decide(p,learner,[])
for(const [,mode] of modes){
 const opts={trace:true,flow:.38,clutter:3}
 const first=run(learner.brain,mode,opts)
 assert.deepEqual(run(learner.brain,mode,opts),first)
 assert.equal(first.hits,first.paths.filter(path=>path.hit).length)
 assert.equal(first.paths.length,12)
}
assert.equal(JSON.stringify(p),stored)
const restored=JSON.parse(stored)
for(let i=0;i<200;i++){step(p);step(restored)}
assert.deepEqual(p,restored)
const birth=pond('offspring',true)
birth.cells.length=1
birth.cells[0].e=120
step(birth)
assert(birth.cells[0].experience)
assert(!birth.cells[1].experience)
console.log('Attention, contact, prediction, isolation, deterministic saves and inheritance passed')
for(const predators of [false,true]){
 const sim=pond('delta',true)
 setPredation(sim,predators)
 for(let i=0;i<10000;i++)step(sim)
 assert(sim.cells.length>0)
 assert(sim.cells.every(v=>Number.isFinite(v.x+v.y+v.e)))
 if(predators)assert(sim.hunts>0)
 console.log('Day 100',predators?'with predators':'without predators',sim.cells.length,'alive',sim.hunts||0,'captures',JSON.stringify(sim).length,'characters')
}
