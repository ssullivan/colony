'use strict'
const assert=require('node:assert/strict')
const {pond,step,decide,setPredation}=require('./pond')
const regions=require('./regions')
const diet=require('./changing')
const obs=require('./observatory')
const make=()=>pond('delta',true,'mixed','intelligence',true,true)
const p=make()
const c=p.cells[0]
Object.assign(c,{x:50,y:60,g:[.5,.5,.5]})
p.cells=[c];p.food=[]
const baseline=decide(p,c)
const r=p.regions[0]
const original=r.state
r.state=1
assert.deepEqual(decide(p,c),baseline)
assert.equal(regions.nutrition(p,0,1),-16)
r.state=original
r.forecast=3
p.t=r.at-regions.warning
regions.tick(p)
assert.equal(r.state,original)
assert.equal(r.signal,3)
assert(decide(p,c).inputs[9]>baseline.inputs[9])
const expected=r.next
p.t=r.at
regions.tick(p)
assert.equal(r.state,expected)
assert.equal(r.cycles,1)
assert.equal(regions.zone({x:959,y:719}),5)
assert.equal(regions.zone({x:320,y:360}),4)
assert.equal(regions.zone({x:0,y:0}),0)
const patch=make()
const grazer=patch.cells[0]
Object.assign(grazer,{x:230,y:215})
const f={x:225,y:215,kind:1,site:0}
for(let i=0;i<regions.capacity;i++)assert.equal(diet.eat(patch,grazer,f),38)
assert.equal(patch.regions[0].stock,0)
const prior=regions.estimate(patch,grazer,1)
patch.regions[0].signal=1
patch.t=179
regions.tick(patch)
assert.equal(patch.regions[0].stock,0)
assert(regions.estimate(patch,grazer,1)<prior)
patch.t=180
regions.tick(patch)
assert.equal(patch.regions[0].stock,regions.capacity)
patch.t=195
patch.food=[]
grazer.x=120
assert(decide(patch,grazer).targets[0].route)
patch.routes=false
assert.equal(decide(patch,grazer).targets.length,0)
patch.routes=true
grazer.x=230
regions.arrive(patch,grazer)
assert.equal(Object.keys(grazer.sites).length,0)
const old=pond('delta',true,'mixed','changing',true,true)
const residents=JSON.stringify(old.cells),food=old.food.map(f=>[f.x,f.y,f.kind])
diet.enable(old,'intelligence')
assert(JSON.stringify(old.cells)===residents)
assert.deepEqual(old.food.map(f=>[f.x,f.y,f.kind]),food)
setPredation(old,true)
const hunter=old.cells.find(c=>c.hunter)
const baby=old.cells.find(c=>!c.hunter)
old.cells=[hunter,baby]
Object.assign(hunter,{x:863,y:605})
Object.assign(baby,{x:865,y:605,age:179})
assert.equal(decide(old,hunter).victim,baby)
baby.age=180
assert.equal(decide(old,hunter).victim,baby)
const pair=obs.create('delta','same')
const result=obs.advance(pair,340)
assert.deepEqual(result[0],result[1])
assert(JSON.stringify(pair[0])===JSON.stringify(pair[1]))
const frozen=obs.create('moss')
const before=JSON.stringify(frozen[0])
assert(JSON.stringify({...frozen[1],frozen:undefined})===before)
obs.advance(frozen,510)
assert.equal(frozen[0].sky,frozen[1].sky)
assert.deepEqual(frozen[0].regions.map(r=>[r.signal,r.at,r.state]),frozen[1].regions.map(r=>[r.signal,r.at,r.state]))
assert(frozen[1].cells.every(c=>!c.tastes&&!c.notes&&!c.learned&&!c.sites&&c.experience.motion.steps===6))
assert(frozen[0].cells.some(c=>c.notes&&c.experience.motion.steps>6))
for(const pool of frozen)for(const swimmer of pool.cells){
 assert.deepEqual(swimmer.brain,pool.origins[swimmer.root].brain)
 assert.deepEqual(swimmer.deep,pool.origins[swimmer.root].deep)
}
const live=make()
for(let j=0;j<490;j++)step(live)
assert(live.cells.some(c=>c.strategy&&c.strategy.delay!==regions.founder.delay))
const copy=live.cells.find(c=>c.strategy)
assert.deepEqual(regions.inherit({adapt:false},copy),copy.strategy)
const restored=JSON.parse(JSON.stringify(live))
for(let j=0;j<150;j++){step(live);step(restored)}
assert(JSON.stringify(live)===JSON.stringify(restored))
assert(live.regions.every(r=>r.stock>=0&&r.stock<=regions.capacity))
assert(live.cells.every(c=>Number.isFinite(c.e)))
console.log('Hidden states, cues, local tastes, harvest, routes, nursery, migration, controls and replay passed')
