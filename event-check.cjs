'use strict'
const assert=require('node:assert/strict')
const E=require('./event-brain'),G=require('./gyms'),P=require('./pond')
const {start}=require('./expanse-check.cjs')
const m=E.create(23),initial=structuredClone(m)
for(let i=0;i<72;i++){
 const x=Array.from({length:32},(_,j)=>.5+.5*Math.sin(i*1.32+j*.71))
 E.observe(m,x,'test')
 const t=m.prev
 assert(t.pred.every(v=>v>=0&&v<=1))
 for(const layer of t.blocks){
  assert.equal(layer.h.length,64)
  assert.equal(layer.att.length,4)
  for(const row of layer.att){
   assert.equal(row.length,Math.min(i+1,32))
   assert(Math.abs(row.reduce((a,b)=>a+b)-1)<1e-10)
  }
 }
}
assert.equal(m.updates,71)
for(const [i,b] of m.w.layers.entries())for(const k of Object.keys(b)){
 assert.notDeepEqual(b[k],initial.w.layers[i][k])
 assert(b[k].every(Number.isFinite))
}
assert.notDeepEqual(m.w.embed,initial.w.embed)
const frozen=structuredClone(m.w)
E.observe(m,Array(32).fill(0),'test',false)
assert.deepEqual(m.w,frozen)
E.clear(m)
assert.equal(m.events.length,0);assert.deepEqual(m.w,frozen)
const w=start('small',true,'transformer')
const a=w.basins[0],p=structuredClone(a)
E.enable({basins:[p]},'shadow')
const c=p.cells[0]
const fresh=JSON.stringify(p)
P.decide(p,c);P.decide(p,c)
assert.equal(fresh===JSON.stringify(p),true)
for(let i=0;i<16;i++){P.step(a);P.step(p)}
assert(c.events92.updates>=1)
const restored=P.initializeBrains(JSON.parse(JSON.stringify(p)))
for(let i=0;i<4;i++){P.step(a);P.step(p);P.step(restored)}
assert(JSON.stringify(restored)===JSON.stringify(p))
const control=structuredClone(p)
delete control.events92
for(const q of control.cells)delete q.events92
assert(JSON.stringify(control)===JSON.stringify(a),'shadow changed the base simulation')
const baby={id:c.id+7777}
E.hatch(p,baby)
assert.equal(baby.events92.updates,0)
assert.notEqual(c.events92.w,baby.events92.w)
const trial=G.create('memory',1)
for(let i=0;i<32;i++)G.run(trial,'train',false)
const snapshot=structuredClone(trial)
for(const mode of ['erase','remove','swap','test'])G.run(trial,mode)
assert.deepEqual(trial,snapshot)
console.log('Cache bounds, head normalization, all matrices learning, interventions, private weights, pure previews, shadow isolation and save replay passed')
