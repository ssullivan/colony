const assert=require('node:assert/strict')
const {pond,step,setPredation,sheltered,decide,WEIGHTS}=require('./pond.js')
function arena(){
 const p=pond('nursery')
 p.cells.length=3
 p.supply=0
 p.currents=false
 p.food=[]
 for(const c of p.cells)Object.assign(c,{x:80,y:85,e:50,a:0,age:100,brain:Array(WEIGHTS).fill(0)})
 setPredation(p,true)
 return p
}
const p=arena()
const [hunter,grazer,rival]=p.cells
rival.hunter=true
assert.equal(decide(p,hunter).victim,grazer)
assert.equal(decide(p,grazer).victim,null)
step(p)
assert.equal(p.hunts,1)
assert.equal(p.captures.length,1)
assert.equal(p.cells.length,2)
assert.equal(rival.digest,65)
assert(rival.e>90&&hunter.e<50)
hunter.hunter=false
assert.equal(decide(p,rival).victim,null)
for(let i=0;i<65;i++)step(p)
assert.equal(p.hunts,1)
step(p)
assert.equal(p.hunts,2)
assert.equal(p.cells.length,1)

const safe=arena()
for(const c of safe.cells)Object.assign(c,{x:236,y:216})
assert(sheltered(safe.cells[1]))
step(safe)
assert.equal(safe.hunts,0)
for(const c of safe.cells)Object.assign(c,{x:60,y:620,age:6})
assert(decide(safe,safe.cells[0]).victim)
safe.cells[2].x=420
safe.cells[1].parent=safe.cells[0].id
safe.cells[1].age=140
step(safe)
assert.equal(safe.hunts,0)
const roles=safe.cells.map(c=>c.hunter)
setPredation(safe,false)
safe.cells[2].age=140
safe.food=[{x:safe.cells[0].x,y:safe.cells[0].y}]
assert.equal(decide(safe,safe.cells[0]).meal,0)
step(safe)
assert.equal(safe.hunts,0)
setPredation(safe,true)
assert.deepEqual(safe.cells.map(c=>c.hunter),roles)
const restored=JSON.parse(JSON.stringify(safe))
for(let i=0;i<100;i++){step(safe);step(restored)}
assert.deepEqual(restored,safe)
console.log('Capture, cooldown, refuge, newborn prey and kin avoidance, toggle and restore passed')

for(const seed of ['delta','sand','reed','fern','lake']){
 const p=pond(seed)
 setPredation(p,true)
 let coexist=0
 for(let day=0;day<150;day++){
  for(let i=0;i<100;i++)step(p)
  const {hunters,n}=p.history.at(-1)
  if(hunters&&hunters<n)coexist++
 }
 console.log(seed,p.hunts,'captures,',coexist,'of 150 days with both roles')
 assert(p.hunts>0)
 assert.equal(p.captures.length,Math.min(100,p.hunts))
 assert(p.captures.every(c=>!sheltered(c)))
 assert(coexist>0)
}
