const world=require('./habitat.js')
const assert=require('node:assert/strict')
const {pond,step,initializeBrains,decide,move,remember,MOTOR_OFFSET,RECURRENT,WEIGHTS,trial,successRate}=require('./pond.js')
function run(p,ticks){
 for(let i=0;i<ticks;i++)step(p)
 return p
}

// The old save schema has no controllers. Migration keeps the residents intact.
const legacy=pond('delta')
delete legacy.origins
delete legacy.neuralStart
delete legacy.baseline
for(const c of legacy.cells){
 delete c.brain
 delete c.root
 delete c.score
}
const old=structuredClone(legacy)
initializeBrains(legacy)
for(const [i,c] of legacy.cells.entries()){
 const {brain,root,score,...resident}=c
 assert.deepEqual(resident,old.cells[i])
 assert.equal(root,c.id)
 assert.equal(brain.length,WEIGHTS)
 assert.equal(score,trial(brain))
}
const upgraded=structuredClone(legacy)
initializeBrains(legacy)
assert.deepEqual(legacy,upgraded)
assert.deepEqual(initializeBrains(old),upgraded)

// Local sensors respect heading, wraparound, nearest contacts, hunger and range.
const c={x:4,y:5,a:0,e:59,g:[.5,.5,.5],brain:Array(WEIGHTS).fill(0)}
const scene={cells:[c,{x:4,y:53}],food:[{x:80,y:5},{x:4,y:677}]}
assert.deepEqual(decide(scene,c).inputs.slice(0,6),[.5,0,0,0,.5,.5])
scene.food=[{x:52,y:5}]
assert.deepEqual(decide(scene,c).inputs.slice(0,6),[.25,.5,.25,0,.5,.5])
scene.food=[{x:932,y:5}]
assert.deepEqual(decide(scene,c).inputs.slice(0,6),[(1-32/96)/2,0,(1-32/96)/2,0,.5,.5])
scene.food=[{x:810,y:5}]
scene.cells=[c]
assert.deepEqual(decide(scene,c).inputs.slice(0,6),[0,0,0,0,0,.5])

// A zero brain always goes straight even with food on its left.
// Flipping a single synapse reverses the learned response.
scene.food=[{x:4,y:677}]
const action=decide(scene,c)
assert.equal(action.turn,0)
assert.equal(action.thrust,.5)
const copy=structuredClone(c)
move(copy,action)
assert.equal(copy.y,c.y)
assert(copy.x>c.x)
c.brain[0]=1
c.brain[MOTOR_OFFSET]=1
const right=decide(scene,c).turn
assert(right>0)
c.brain[MOTOR_OFFSET]=-1
assert.equal(decide(scene,c).turn,-right)
c.a=Math.PI
assert(Math.abs(decide(scene,c).turn)<1e-9)

// Force one split. Mutations must not change a parent or the archived brain.
const family=pond('family')
family.cells.length=1
const parent=family.cells[0],original=parent.brain.slice()
parent.e=120
step(family)
const child=family.cells[1]
assert.equal(child.parent,parent.id)
assert.equal(child.root,parent.root)
assert.equal(child.gen,parent.gen+1)
assert.notEqual(child.brain,parent.brain)
const changed=child.brain.filter((w,i)=>w!==original[i]).length
assert(changed>0&&changed<WEIGHTS)
assert.deepEqual(original,parent.brain)
assert.deepEqual(original,family.origins[parent.id].brain)
assert.equal(child.score,trial(child.brain))

// Measuring an individual never advances the pond or changes the random stream.
const a=run(pond('delta'),500)
const restored=JSON.parse(JSON.stringify(a))
const paths=[]
assert.equal(trial(a.cells[0].brain,paths),a.cells[0].score)
assert.equal(paths.length,12)
assert.equal(paths.filter(path=>path.hit).length,a.cells[0].score)
assert(paths.every(path=>path.points.length<=60))
assert.deepEqual(restored,a)
assert.deepEqual(run(initializeBrains(restored),500),run(a,500))
assert.deepEqual(a,run(pond('delta'),1000))
const barren=pond('barren')
barren.supply=0
assert.equal(run(barren,5000).cells.length,0)
assert.equal(successRate(barren.cells),null)

// Navigation, seasonal cycles and current shelter.
const lab=pond('bench')
const swimmer=lab.cells[0]
Object.assign(swimmer,{x:410,y:305,a:0,g:[.5,.5,.5],brain:Array(WEIGHTS).fill(0)})
lab.cells=[swimmer]
lab.food=[{x:550,y:305}]
const view=decide(lab,swimmer)
assert(view.inputs[7]>.5)
assert(world.blocked(swimmer,140,0,140**2))
assert(world.blocked({x:10,y:174},-150,0,150**2))
assert.equal(world.climate({t:1000,seasons:false}).factor,1)
const sheltered=world.tiles[world.index(236,216)]
assert(Math.hypot(sheltered.u,sheltered.v)<.08)
lab.currents=false
for(let i=0;i<30;i++)move(swimmer,{turn:0,thrust:1},lab)
assert(world.clear(swimmer,7)&&swimmer.x<435)
lab.currents=true
const drift={x:125,y:98}
world.drift(lab,drift,3)
assert.notEqual(drift.x,125)
assert(world.climate({t:1000,seasons:true}).factor>world.climate({t:3000,seasons:true}).factor)

// A sender leaves a single chemical. It diffuses into a receiver's tile, changes
// its steering, then influences a later action through a recurrent connection.
const sender={...swimmer,x:104,y:104,brain:Array(WEIGHTS).fill(0)}
sender.brain[MOTOR_OFFSET+2*6+5]=1
Object.assign(swimmer,{x:120,y:104})
lab.currents=false
swimmer.brain[9]=1
swimmer.brain[RECURRENT]=1
swimmer.brain[MOTOR_OFFSET]=1
world.emit(lab,sender,decide(lab,sender).emit)
assert.equal(decide(lab,swimmer).turn,0)
world.mix(lab)
const signal=decide(lab,swimmer)
assert(signal.turn>0)
assert.equal(signal.inputs[10]+signal.inputs[11],0)
remember(swimmer,signal)
lab.signals=false
assert(decide(lab,swimmer).turn>0)
lab.memory=false
assert.equal(decide(lab,swimmer).turn,0)
for(let i=0;i<200;i++)world.mix(lab)
assert.equal(Math.max(...lab.field),0)
console.log('Habitat, communication and recurrent memory passed')

const seeds=['delta','reed','fern','lake','sand']
if(process.argv.includes('--extended'))seeds.push('ripple','sky','cloud','stone','reef')
const percent=n=>(100*n).toFixed(1)+'%'
let before=0,after=0
for(const seed of seeds){
 const p=run(pond(seed),20000)
 assert(p.cells.length>0)
 assert(p.births>54)
 assert(p.history.length<=151)
 for(const c of p.cells){
  assert(world.clear(c,7))
  assert(c.memory.every(v=>Math.abs(v)<=1))
  assert(c.g.every(x=>x>=0&&x<=1))
  assert(c.x>=0&&c.x<960&&c.y>=0&&c.y<720)
  assert(c.brain.length===WEIGHTS&&c.brain.every(w=>Math.abs(w)<=4))
  assert(p.origins[c.root])
  assert.equal(c.score,trial(c.brain))
 }
 assert(p.food.every(f=>world.clear(f,3)))
 assert(p.field.every(v=>v>=0&&v<=1))
 const current=successRate(p.cells)
 assert.equal(p.history.at(-1).success,current)
 before+=p.baseline
 after+=current
 console.log(seed,p.cells.length,'alive at day 200',percent(p.baseline),'→',percent(current))
}
console.log('Mean across seeds',percent(before/seeds.length),'→',percent(after/seeds.length))
assert(after/seeds.length>before/seeds.length+.4)
