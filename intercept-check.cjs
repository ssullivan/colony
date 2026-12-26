'use strict'
const assert=require('node:assert/strict'),I=require('./intercept'),A=require('./patient'),F=require('./frontier')
const c={}
I.hatch(c)
const f=v=>I.forecast(c.intercept,[30,0,0],[0,v,0],[0,v,0],0,.9)
assert.equal(f(0).h,0)
assert(f(2).h>0&&f(2).miss<f(2).direct&&f(-2).aim[1]===-f(2).aim[1])
const p={memory:true,reinforce:true,hunt90:{mode:'learn'}}
const step=v=>I.commit(p,c,{hunt90:{speed:[0,v,0]},intercept106:f(v),integration:{next:{}}})
step(1);step(2)
assert.equal(c.intercept.lessons,1)
assert(f(1).next[1]>1)
p.frozen=true;step(3);assert.equal(c.intercept.lessons,1)
p.memory=false;step(1);assert.equal(c.intercept.lessons,0)
const w=I.enable(A.enable(F.start('delta','loop'),'learn','learn'),106)
for(let i=0;i<10;i++)F.advance(w)
assert(w.basins.flatMap(p=>p.cells).filter(h=>h.hunter).every(h=>h.intercept))
console.log('Mirrored forecasts, correction, freeze, erasure and v106 sea passed')
