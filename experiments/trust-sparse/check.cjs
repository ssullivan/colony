'use strict'
const assert=require('node:assert/strict')
const {gate,prior,predict,evaluate}=require('./run.cjs')
const {create}=require('../../mushroom')
const {summarize}=require('../shared-sparse/run.cjs')
const g=gate()
assert.equal(g.weight(),prior)
g.observe(.5,.6)
assert.equal(g.weight(),1)
g.observe(.5,-1)
assert.equal(g.weight(),0)
const wires=create(123).wires
const f=(t,target)=>({t,x:Array(48).fill(.1),cues:Array(22).fill(0),
 events:[{head:0,base:[.3,.2,.1,.4],end:t+8,y:[target,0,0,0]},
 {head:4,base:[.2,.3,.4],end:t+24,y:[0,target,0]}]})
const fish={wires,frames:[f(1,1),f(9,1),f(10,0),f(18,0),f(19,1),f(26,1),f(39,0)]}
const copy=structuredClone(fish),a=predict(fish)
assert.deepEqual(fish,copy)
copy.frames[0].events[0].y[0]=0
const b=predict(copy)
assert.deepEqual(a.slice(0,4),b.slice(0,4))
assert.equal(a[4][0].mix,prior)
assert.notEqual(a[4][0].values.stock512,b[4][0].values.stock512)
assert.notEqual(a[5][1].values.shared,b[5][1].values.shared)
assert.equal(a[5][1].values.adaptive,b[5][1].values.adaptive)
assert.equal(a[6][0].mix,prior)
assert.notEqual(a[8][0].mix,prior)
assert.deepEqual(a,predict(fish))
const data={seed:'toy',rows:Array.from({length:93},()=>fish),ticks:200}
const pilot=summarize(data),check=evaluate(data)
for(let i=0;i<7;i++){
 assert.equal(check.heads[i].n,pilot.n[i])
 for(const arm of ['stock512','native','bias'])assert.equal(check.heads[i].loss[arm],pilot.arms[arm].loss[i])
}
assert.equal(check.discrimination.n,93)
console.log('Delayed gate, clipping, credit isolation, transfer, repeatability and pilot equivalence passed')
