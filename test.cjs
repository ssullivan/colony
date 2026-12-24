const assert=require('node:assert/strict')
const {pond,step,initializeBrains,decide,move,WEIGHTS,trial,successRate}=require('./pond.js')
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
 assert.equal(brain.length,47)
 assert.equal(score,trial(brain))
}
const upgraded=structuredClone(legacy)
initializeBrains(legacy)
assert.deepEqual(legacy,upgraded)
assert.deepEqual(initializeBrains(old),upgraded)

// Local sensors respect heading, wraparound, nearest contacts, hunger and range.
const c={x:4,y:5,a:0,e:59,g:[.5,.5,.5],brain:Array(WEIGHTS).fill(0)}
const scene={cells:[c,{x:4,y:53}],food:[{x:80,y:5},{x:4,y:677}]}
assert.deepEqual(decide(scene,c).inputs,[.5,0,0,0,.5,.5])
scene.food=[{x:52,y:5}]
assert.deepEqual(decide(scene,c).inputs,[.25,.5,.25,0,.5,.5])
scene.food=[{x:932,y:5}]
assert.deepEqual(decide(scene,c).inputs,[(1-32/96)/2,0,(1-32/96)/2,0,.5,.5])
scene.food=[{x:810,y:5}]
scene.cells=[c]
assert.deepEqual(decide(scene,c).inputs,[0,0,0,0,0,.5])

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
c.brain[35]=1
const right=decide(scene,c).turn
assert(right>0)
c.brain[35]=-1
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
  assert(c.g.every(x=>x>=0&&x<=1))
  assert(c.x>=0&&c.x<960&&c.y>=0&&c.y<720)
  assert(c.brain.length===WEIGHTS&&c.brain.every(w=>Math.abs(w)<=4))
  assert(p.origins[c.root])
  assert.equal(c.score,trial(c.brain))
 }
 const current=successRate(p.cells)
 assert.equal(p.history.at(-1).success,current)
 before+=p.baseline
 after+=current
 console.log(seed,p.cells.length,'alive at day 200',percent(p.baseline),'→',percent(current))
}
console.log('Mean across seeds',percent(before/seeds.length),'→',percent(after/seeds.length))
assert(after/seeds.length>before/seeds.length+.4)
