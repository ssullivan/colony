'use strict'
const assert=require('node:assert/strict')
const T=require('./patience-trial'),S=require('./patience'),N=require('./anemones'),Q=require('./inquiry')
const {action}=require('./inquiry-trial'),{sea}=require('./inquiry-study.cjs'),P=require('./passage')
const {create}=require('./personal-study.cjs')
const w=create('delta'),p=w.basins[0],fish=p.cells.find(c=>!c.hunter),initial=JSON.stringify(w)
const twins=options=>T.compare(p,fish,options)
const test=opts=>twins(opts).map(v=>v.tap)
const [a,b]=twins()
assert.equal(a.danger,b.danger)
assert.deepEqual([a.recovery,b.recovery],[2.5/3,.5])
assert.deepEqual([a.energy,b.energy],[9,10])
assert.deepEqual([a.elapsed,b.elapsed],[10,0])
assert.deepEqual(test(),[true,false])
assert.deepEqual(test({swap:true}),[false,true])
assert.deepEqual(test({harm:true}),[true,false])
assert.deepEqual(test({gene:0}),[false,false])
assert.deepEqual(test({hunger:1}),[false,false])
assert.deepEqual(test({mode:'innate'}),[true,true])
assert.deepEqual(test({mode:'direct'}),[false,false])
assert.deepEqual(test({mode:'test'}),[true,true])
const [light,full]=twins({harm:true})
assert(light.hurt>.15&&light.hurt<full.hurt)
assert.deepEqual([light.energy,full.energy],[-1,-10])
for(const rival of [false,true]){
 const q=T.train(p,fish,rival),[c,d]=q.cells,m=c.anemone.context.patience
 assert.equal(m.seen,3)
 assert.equal(m.hits,1)
 assert.equal(m.won,+!rival)
 assert.equal(m.lost,+rival)
 assert.equal(d.anemone.visits,+rival)
 assert.equal(c.anemone.visits,3)
}
assert.equal(initial,JSON.stringify(w))
assert.throws(()=>S.enable(w,'learn'),/tail/)
assert.throws(()=>S.enable(w,'bad'),/rule/)
function tank(){
 const q=T.train(p,fish,false)
 q.anemones.sting=[2,3]
 q.anemones.fins.patience='test'
 return q
}
function decide(q){
 const a=action()
 N.plan(q,q.cells[0],a)
 return a
}
function stroke(q){
 const c=q.cells[0],a=decide(q)
 N.contact(q,c,a)
 q.t++;c.age++
 return a
}
const q=tank(),[c]=q.cells,o=q.anemones.beds[0],t=q.t,e=c.e
const before=JSON.stringify(q)
assert(decide(q).feeding.tap)
assert.equal(JSON.stringify(q),before)
const hidden=structuredClone(q)
hidden.anemones.sting=[0,1]
assert.deepEqual(decide(q),decide(hidden))
assert(stroke(q).feeding.tap)
assert.equal(o.shut,t+10)
assert.equal(c.e,e-1)
const resumed=JSON.parse(JSON.stringify(q))
for(let i=1;i<10;i++){
 assert(stroke(q).hover);stroke(resumed)
 assert.equal(c.e,e-1)
}
assert(!stroke(q).feeding);stroke(resumed)
assert.equal(c.e,e+9)
assert.equal(o.shut,t+130)
assert.equal(o.fold,undefined)
assert.equal(c.anemone.context.patience.won,2)
assert.equal(JSON.stringify(q),JSON.stringify(resumed))
for(const edit of [
 (q,a)=>q.memory=false,(q,a)=>q.frozen=true,(q,a)=>q.forecast=false,(q,a)=>q.reinforce=false,
 (q,a)=>q.pain.mode='silent',(q,a)=>a.hurt={levels:[.2]},(q,a)=>a.evade=true,
 (q,a)=>a.integration.next.asleep=true,(q,a)=>a.warning={peak:.16},q=>q.cells[0].body.breath=.34
]){
 const q=tank(),a=action()
 edit(q,a);N.plan(q,q.cells[0],a)
 assert(!a.feeding,String(edit))
}
for(const interrupt of [{withdraw:true},{startled:true},{maneuver:0},{face:{near:true}},{rim:{}}]){
 const q=tank(),[c]=q.cells,e=c.e
 N.contact(q,c,Object.assign(decide(q),interrupt))
 assert.equal(c.e,e+10)
 assert.equal(q.anemones.beds[0].shut,q.t+120)
}
const frozen=tank()
stroke(frozen);frozen.frozen=true
assert(!stroke(frozen).hover)
assert(!frozen.cells[0].anemone.context.patience.pending)
const erased=tank()
erased.memory=false;stroke(erased)
assert(!erased.cells[0].anemone.context.patience)
const m=S.memory()
m.seen=2;m.hits=1;m.by[2]={age:1,hurt:true}
const risk=(age,mode)=>S.estimate(.5,.3,age,m,2,mode).danger
assert(risk(2,'learn')>risk(500,'learn')&&risk(500,'learn')>risk(500,'shift'))
assert.equal(risk(2,'innate'),risk(500,'innate'))
const old=sea('delta','tap'),world=structuredClone(old)
S.enable(world,'off')
assert.equal(JSON.stringify(world),JSON.stringify(old))
S.enable(world,'learn')
const [basin]=world.basins,parent=basin.cells.find(c=>!c.hunter)
assert(basin.anemones.fins.inquiry==='tap')
const child=structuredClone(parent);child.id+=1000
N.hatch(child);child.anemone.fin={}
S.born(child,parent,basin.anemones.fins.seed)
assert(Math.abs(child.anemone.fin.patience-parent.anemone.fin.patience)<=.14)
assert.notEqual(child.anemone.fin.patience,parent.anemone.fin.patience)
assert(!child.anemone.context.patience)
Q.enable(world,'near')
assert.equal(basin.anemones.fins.patience,'learn')
for(let i=0;i<48;i++)P.advance(world)
const saved=JSON.parse(JSON.stringify(world))
for(let i=0;i<8;i++){P.advance(world);P.advance(saved)}
assert.equal(JSON.stringify(world)===JSON.stringify(saved),true)
console.log('Twin transfer, rival, hunger, motor interruption, closure, sensory privacy, erasure, mutation, replay and compatibility passed')
