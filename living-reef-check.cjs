'use strict'
const assert=require('node:assert/strict'),W=require('./tank-width')
const {setup}=require('./fitness-study.cjs'),R=require('./living-reef'),H=require('./habitat')
const {zone}=require('./regions'),Arms=require('./arms'),P=require('./pond'),T=require('./passage')
const Column=require('./column'),A=require('./experiments/live-sparse/memory'),Smell=require('./plumes')
const w=setup('reef-season-1'),baseline=structuredClone(w)
R.enable(w)
for(const [i,p] of w.basins.entries()){
 const {reef86:r,...rest}=p
 assert.deepEqual(rest,baseline.basins[i])
 assert.equal(r.beds.length,24)
 for(const t of [0,99,100,299,300,399,400]){
  assert(R.until(t)>=1&&R.until(t)<=200)
  assert.equal(r.beds.filter(b=>R.open(r,b,t)).length,12)
  for(const [j,b] of r.beds.entries()){
   assert.equal(zone(b),Math.floor(j/4))
   assert(H.clear(b,21)&&!H.ledges.resolve(p.ledges,{...b},21))
   assert.notEqual(R.open(r,b,t),R.open(r,b,t+R.until(t)))
   assert.equal(R.open(r,b,t),R.open(r,b,t+400))
   assert.notEqual(R.open(r,b,t),R.open({...r,polarity:r.polarity^1},b,t))
  }
 }
 for(let i=0;i<6;i++){
  const four=r.beds.slice(4*i,4*i+4)
  for(const key of ['scent','deep'])for(const bit of [0,1])
   assert.equal(four.filter(b=>b[key]===bit&&R.open(r,b,0)).length,1)
 }
}
assert.deepEqual(R.enable(w),R.enable(baseline))
const clone=structuredClone(w.basins[0]),r=clone.reef86
for(const extra of [{site:0},{pod:{}},{mineral:true},{hand:true},{bud:0},{sifted:0}]){
 const f={...extra,x:10,y:10,z:40,kind:0},before={...f}
 R.settle(clone,f);assert.deepEqual(f,before)
}
const n=clone.food.length
for(let i=0;i<100;i++){
 const f={x:20,y:99,z:20,kind:i%3,payload:12,expires:210}
 R.settle(clone,f)
 assert.equal(zone(f),0)
 assert.equal(f.payload,12);assert.equal(f.expires,210)
 if(f.bed86!=null){
  assert(R.open(r,r.beds[f.bed86],0))
  const old={...f}
  Column.drift(clone,f);assert.deepEqual(f,old)
  clone.food.push(f)
 }
}
assert(r.deliveries>0&&r.deliveries<100)
assert.equal(clone.food.length,n+r.deliveries)
const b=r.beds.find(b=>!R.open(r,b,0)),h=clone.cells.find(c=>c.hunter&&c.arms.style===1)
Object.assign(h,{x:b.x,y:b.y,z:b.z})
const water=()=>{const x=[0,0,0,0];R.perfume(clone,h,x);return x}
const scent=water()
assert(scent[b.scent]>.8)
const fish=clone.cells.find(c=>!c.hunter)
Object.assign(fish,{x:b.x,y:b.y,z:b.z})
fish.nose.level.fill(0);Smell.breathe(clone,fish)
assert(fish.nose.sense[b.scent]>0)
clone.t=99;R.tick(clone)
assert(h.canopy86&&!Arms.visible(fish,h,45**2,100))
clone.t=100;R.tick(clone)
assert(!h.canopy86&&Arms.visible(fish,h,45**2,100))
assert.deepEqual(scent,water())
assert.equal(clone.food.length,n+r.deliveries)
assert(clone.food.every(f=>f.bed86==null))
A.enable(w)
const p=w.basins[0]
for(let t=0;t<20;t++)P.step(p)
assert(p.cells.some(c=>c.fly.association?.brains[0].n===2048&&c.fly.association.count[0]>0))
const twin=JSON.parse(JSON.stringify(w))
for(const q of twin.basins)P.initializeBrains(q)
T.advance(w);T.advance(twin)
assert.equal(JSON.stringify(w)===JSON.stringify(twin),true)
console.log(W,'five basins, cue balance, cover, scent, conserved food, intact learning and deterministic reload passed')
