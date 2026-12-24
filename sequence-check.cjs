'use strict'
const assert=require('node:assert/strict')
const R=require('./sequence'),T=require('./sequence-trial'),B=require('./builder')
const W=require('./builder-weights'),N=require('./nests'),P=require('./permanence')
const {setup}=require('./longevity-study.cjs'),A=require('./passage')
const {audit}=require('./nest-study.cjs')
const brain=R.train()
for(const way of Object.keys(T.ways)){
 const last=T.trial(brain,257,3,way).at(-1)
 assert.equal(last.truth,3)
 assert.equal(Math.round(last.amount),way==='hidden'?4:3)
}
const view=Array(81).fill(null),m={}
for(let i=1;i<=4;i++){
 const n=R.revisit(brain,m,view,32,2,false)
 assert.equal(Math.round(n),i)
}
assert.equal(Math.round(R.revisit(brain,m,view,32,2,true)),1)
const empty=Array(81).fill(0),other={}
R.revisit(brain,other,empty,32,1,false)
assert.equal(Math.round(R.revisit(brain,other,empty,22,2,false)),1)
assert.equal(W[0].length,24)
assert(W[0].every(row=>row.length===10))
assert(W[1].length===5&&W[1].every(row=>row.length===25))
const pebble={angle:.52,d:32,z:0,vz:0,confidence:1,mouth:19,rim:false}
const options=[pebble,{...pebble,rim:true}]
assert.equal(B.choose(options,false).i,0)
assert.equal(B.choose(options,true).i,1)
const mutant=structuredClone(W)
mutant[1][0].fill(0)
assert.equal(B.choose(options,false,0,mutant),null)
const fish=B.hatch(),twin=B.hatch()
B.learn(fish,1,false)
assert(B.hold(fish,1)<B.hold(twin,1))
assert.equal(twin.trials,0)
const focus={x:5,y:0,z:0,age:4,stone:true}
assert(B.recall(focus,[{...focus,stone:false}],false,false).empty)
assert(B.recall(focus,[{...focus,x:7}],false,false).seenAgain)
assert.deepEqual(B.recall({...focus,age:32},[],true,false),{})
for(let i=0;i<96;i++){
 const run=(mode,taken)=>P.test(mode,taken,i*3,(i%16-7.5)/6)
 const seen=run('builder',false),gone=run('builder',true),blind=run('blind',false)
 assert(seen[1].hidden&&seen.at(-1).recognized&&seen.at(-1).grip)
 assert(gone.at(-1).empty&&!gone.at(-1).point&&!gone.at(-1).grip)
 assert(!blind.some(f=>f.grip||f.hidden))
 for(const f of seen)if(f.covered){
  assert.deepEqual(f.motor,gone[f.t].motor)
  assert.deepEqual(f.point,gone[f.t].point)
  assert(!f.grip)
 }
}
const world=N.enable(setup('weave','long'),'builder',true)
for(let i=0;i<65;i++)A.advance(world)
let tracking=0
for(const p of world.basins){
 audit(p)
 const before=JSON.stringify(p)
 for(const c of p.cells){
  const a={range:90,meal:-1,thrust:0,turn:0}
  N.plan(p,c,a)
  if(c.nest.builder?.focus){
   tracking++
   assert.deepEqual(Object.keys(c.nest.builder.focus).sort(),['age','stone','x','y','z'])
   assert(!c.nest.origin)
  }
 }
 assert(JSON.stringify(p)===before)
}
assert(tracking>0)
const restored=JSON.parse(JSON.stringify(world))
for(let t=0;t<12;t++){A.advance(world);A.advance(restored)}
assert(JSON.stringify(world)===JSON.stringify(restored))
console.log('Private memories, neural control, 96 occlusions, hidden theft, expiry, inspection purity and live replay passed')
