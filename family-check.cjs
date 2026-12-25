'use strict'
const assert=require('node:assert/strict'),{setup}=require('./coast-study.cjs')
const P=require('./pond'),F=require('./family')
const [p]=setup('guard').basins
const h=p.cells.find(c=>c.hunter),[adult,fry]=p.cells.filter(c=>!c.hunter)
p.cells=[h,adult,fry];p.food=[];p.supply=0;p.nursery.guard=320 // old save
for(const c of p.cells){
 Object.assign(c,{x:90,y:110,z:32,age:600,a:0,pitch:0,e:120})
 Object.assign(c.arms,{power:.3,style:0,spines:0})
}
fry.age=0;fry.x=101;h.x=103;h.a=Math.PI
adult.arms.power=1
F.birth(fry,adult)
const initial=JSON.stringify(p)
assert.equal(P.decide(p,h).victim,fry)
assert.equal(P.decide(p,adult).family.best,3)
assert.equal(JSON.stringify(p),initial)
function assay(erase){
 const u=JSON.parse(initial),[hunter,guard,child]=u.cells
 if(erase==='imprint')guard.temporal.mind.family.young.fill(0)
 if(erase==='motor')guard.temporal.g.family=F.initial.map(row=>row.map(()=>0))
 if(erase==='distance')guard.x-=25
 P.step(u)
 return [u.hunts,u.familyStats?.contact??0,u.cells.includes(child),hunter.gut.packets.length]
}
assert.deepEqual(assay(),[0,1,true,0])
for(const erase of ['motor','imprint','distance'])assert.deepEqual(assay(erase),[1,0,false,1])
p.cells=[adult,fry]
adult.x=fry.x+34
assert.equal(P.decide(p,fry).family.best,1)
const learned=structuredClone(fry.temporal.mind.family)
fry.temporal.mind.family.adult.fill(0)
assert.equal(P.decide(p,fry).family.best,0)
fry.temporal.mind.family=learned
assert.equal(P.decide(p,fry).family.best,1)
adult.x=fry.x+400
assert.equal(P.decide(p,fry).family.best,0)
// Matched traces. Only the hazard during the next twelve strokes changes.
p.forest.beds=[{x:110,y:116,top:30,kind:1,radius:54,mass:1}]
function sample(c,d){
 const a={range:95,meal:-1,integration:{next:{}},cost:0,turn:0,thrust:0,dive:0}
 F.plan(p,c,a,d&&{x:d,y:0,z:0,dist:d})
 return a
}
const memories=[]
for(const safe of [true,false]){
 const c=structuredClone(fry)
 const a=sample(c,10)
 assert.equal(a.family.best,2)
 F.finish(p,c,a)
 for(let i=0;i<12;i++)F.finish(p,c,sample(c,safe?0:1))
 const probe=sample(c,50).family
 assert.equal(probe.best,safe?2:0)
 memories.push(probe.logits[1])
 p.memory=false;F.finish(p,c,{});p.memory=true
 assert(!c.temporal.mind.family)
}
assert(memories[0]>memories[1])
console.log('Family imprint, neural erasure, reach, interrupted attack and cover learning passed',memories)
