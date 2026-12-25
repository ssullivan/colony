'use strict'
const assert=require('node:assert/strict')
const C=require('./place-cells'),L=require('./place-lesson'),G=require('./pursuit')
const P=require('./pond'),T=require('./passage'),E=require('./expanse-check.cjs'),N=require('./places')
const test=L.teach(),m=test.m,snap=JSON.stringify(test)
const direction=brain=>C.cue(brain,L.pressure)?.front
assert(direction(m)<0)
assert(direction(L.probe(test,'open').twin)>0)
assert.equal(direction(L.probe(test,'erase').twin),undefined)
assert.equal(JSON.stringify(test),snap)
// Only the weight bank moves. Keep the recipient's same current pose,
// drive and attention. No donor itinerary or cached decision is available.
const recipient=L.probe(test,'open').twin
recipient.w=structuredClone(m.w)
assert(direction(recipient)<0)
recipient.w.food.fill(0)
assert.equal(JSON.stringify(test),snap)
const quiet={front:0,side:0,turn:0,pressure:L.pressure,effort:0,dive:0,change:0}
for(let i=0;i<560;i++)C.step(recipient,quiet)
assert(!recipient.w.link.some(row=>Object.values(row).some(v=>v<0)))
const cell=C.hatch()
for(let i=0;i<500;i++)C.step(cell,{...quiet,front:14,turn:.012})
assert.equal(cell.w.input.length,160)
for(const [i,row] of cell.w.link.entries())for(const j in row)assert.equal(row[j],cell.w.link[j][i])
const child={}
N.hatch(child)
assert.equal(child.places.cells,undefined)
const fish={places:{cells:m},body:{change:0,breath:0,distress:0},yawRate:0}
const sys={routes:true,memory:true,reinforce:true}
function decide(extra){
 const a={pressure:L.pressure,meal:-1,...extra}
 C.plan(sys,fish,a,G.motor)
 return a
}
assert(decide({}).detour.returning)
for(const guard of ['evade','alarm','rest','withdraw','surfacing','victim','grazing'])
 assert(!decide({[guard]:true}).detour)
assert(!decide({meal:0}).detour)
fish.body.breath=.5
assert(!decide({}).detour)
assert.equal(JSON.stringify(test),snap)
// Neural food weight weakens only if its location was visible and empty.
const meal=C.hatch()
C.step(meal,{...quiet,ate:true})
for(let i=0;i<60;i++)C.step(meal,quiet)
assert.equal(C.inspect(meal,L.pressure,()=>false),undefined)
assert.equal(C.inspect(meal,L.pressure,()=>true),0)
const w=E.start('long',true,'detour','fork','tracks')
require('./optic').enable(w,'split')
require('./liquid').enable(w)
for(const b of w.basins)b.navigation.trail=b.navigation.outcomes=true
for(let t=0;t<45;t++)T.advance(w)
const p=w.basins[0],c=p.cells.find(o=>!o.hunter)
assert(c.places.cells.w.input.length)
assert(!c.places.records.length)
const before=JSON.stringify(c.places.cells)
P.decide(p,c)
assert.equal(JSON.stringify(c.places.cells),before)
const clone=JSON.parse(JSON.stringify(w))
for(let t=0;t<16;t++){T.advance(w);T.advance(clone)}
assert.equal(JSON.stringify(c.places.cells),JSON.stringify(clone.basins[0].cells.find(o=>o.id===c.id).places.cells))
E.check(w)
p.memory=false;T.advance(w)
assert(!c.places.cells)
console.log('Inhibition, transfer, forgetting, capacity, safety, inspection, replay, erasure and water passed')
