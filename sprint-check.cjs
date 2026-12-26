'use strict'
const assert=require('node:assert/strict'),I=require('./intercept'),A=require('./patient'),F=require('./frontier')
const w=I.enable(A.enable(F.start('delta','loop'),'learn','learn'),107)
const hunters=w.basins.flatMap(p=>p.cells).filter(h=>h.hunter)
assert.deepEqual(hunters.map(h=>h.arms.style).sort(),[0,0,1,2,2,3])
const c=structuredClone(hunters.find(h=>h.sprint))
function swim(rest){
 const a={cost:0,hunt90:{target:[25,0,0]},integration:{next:{}},rest,thrust:rest?0:1}
 I.sprint(c,a);I.recover(c,a)
 return a
}
const first=swim(false)
for(let t=0;t<8;t++)swim(false)
const tired=swim(false)
assert(first.stride>1.5&&tired.stride<1&&first.cost>tired.cost)
for(let t=0;t<20;t++)swim(true)
assert.equal(swim(false).stride,first.stride)
for(let t=0;t<20;t++)F.advance(w)
assert(hunters.every(c=>Number.isFinite(c.e)))
console.log('Six founders, four morphs, burst acceleration, cost, fatigue and recovery passed')
