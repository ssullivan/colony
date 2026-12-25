'use strict'
process.env.COLONY_WIDTH='1440'
const assert=require('node:assert/strict')
const A=require('./memory'),E=require('../../expanse-check.cjs'),T=require('../../passage')
const S=require('../../social'),F=require('../../fanout')
const world=E.start('small',true,'association-check','fork','tracks')
const pool=world.basins[0],fish=pool.cells.filter(c=>!c.hunter)
const sample=structuredClone(pool),[a,b]=sample.cells.filter(c=>!c.hunter)
const m=A.create(),view={fan:F.begin(sample,a),integration:{next:{},sky:{hazard:false}},
 targets:[],turn:0,thrust:1,dive:0,contact:{k:0,level:1}}
assert.equal(A.cues(a,view).length,48)
function visit(c,t,changes={}){
 sample.t=t
 m.observe(sample,c,{...view,...changes})
}
visit(a,1);visit(b,1)
const s=m.inspect(a)
assert.equal(s.body.blocks,s.call.blocks)
assert.deepEqual(s.last.blocks.map(v=>v.length),[26,104])
for(let i=2;i<=8;i++)visit(a,i,{swallowed:i===5})
assert.deepEqual(m.scores.count,[0,0,0,0,0,0,0])
visit(a,9)
assert.equal(s.lastLesson[3].y,1)
assert.deepEqual(s.lastLesson[3].estimates,[.5,.5])
assert.deepEqual(m.scores.count,[1,1,1,1,0,0,0])
for(const brain of s.brains){
 assert(brain.rows[3].some(v=>v>0))
 assert(!brain.rows[4].some(Boolean))
}
for(const brain of m.inspect(b).brains)assert(brain.rows.every(row=>!row.some(Boolean)))
for(let i=10;i<=25;i++)visit(a,i)
assert.deepEqual(m.scores.count,[3,3,3,3,1,1,1])
assert.equal(s.lastLesson[4].y,1)
assert.equal(s.lastLesson[6].y,.75)
visit(a,26,{integration:{next:{asleep:true}}})
assert.equal(s.body,null);assert.equal(s.call,null)
sample.memory=false;visit(a,27)
assert.equal(m.inspect(a),undefined)
assert.equal(fish.length,11)

const control=structuredClone(world),both=A.create(),solo=A.create([2048])
const finish=S.finish
for(let i=0;i<50;i++){
 both.advance(world)
 T.advance(control)
}
assert.equal(S.finish,finish)
assert.deepEqual(world,control)
assert(both.scores.count.every(n=>n>0))
for(const a of [both.scores.base,...both.scores.loss])
 assert(a.every((loss,k)=>loss>=0&&loss<=both.scores.count[k]))
const twin=E.start('small',true,'association-check','fork','tracks')
for(let i=0;i<50;i++)solo.advance(twin)
assert.deepEqual(solo.scores.loss[0],both.scores.loss[1])
assert.deepEqual(solo.scores.count,both.scores.count)
console.log('Delayed outcomes, cell sharing, reset, private weights, matched scores and unchanged simulation passed')

// The opt-in controller is private, serializable and causal. A grazer's
// first window cannot change a command using its own future outcome.
const P=require('../../pond')
for(const width of [512,2048]){
 const tank=structuredClone(sample)
 tank.memory=true
 const study={basins:[tank]}
 A.enable(study,width)
 const [one,two]=tank.cells.filter(c=>!c.hunter)
 const step=(t,c,meal=false)=>{
  tank.t=t
  A.observe(tank,c,{...view,swallowed:meal,fan:F.begin(tank,c)})
 }
 const noSignal=()=>A.signal(tank,one).every(v=>v===0)
 step(1,one);step(1,two)
 const layer=one.fly.association,bank=layer.brains[0]
 assert.equal(bank.n,width)
 assert.equal(layer.body.blocks,layer.call.blocks)
 assert.equal(layer.body.blocks[0].length,width===512?26:104)
 assert.equal(layer.lastLesson,undefined)
 assert(noSignal())
 for(let t=2;t<9;t++)step(t,one,true)
 assert(noSignal())
 step(9,one)
 assert(A.signal(tank,one)[3]>0)
 assert(A.signal(tank,one).slice(4).every(x=>!x))
 assert(two.fly.association.brains[0].rows.every(row=>row.every(x=>!x)))
 assert.equal(bank.rows[3].filter(Boolean).length,layer.body.blocks[0].length)
 const frozen=JSON.stringify(one)
 const muted={...tank,fly:{...tank.fly,muteAssociation:true}}
 const command=P.decide(tank,one),off=P.decide(muted,one)
 assert.notDeepEqual(command.nerves,off.nerves)
 assert.notDeepEqual(command.integration.state,off.integration.state)
 assert.equal(JSON.stringify(one),frozen)
 const erased=structuredClone(one)
 for(const row of erased.fly.association.brains[0].rows)row.fill(0)
 const test=peer=>P.decide({...tank,cells:tank.cells.map(o=>o===one?peer:o)},peer)
 assert.deepEqual(test(erased),off)
 assert.deepEqual(test(JSON.parse(frozen)).nerves,command.nerves)
 const hatch={id:9526}
 F.hatch(tank,hatch,one)
 assert(!hatch.fly.association)
 assert.notEqual(hatch.fly.model.wires,one.fly.model.wires)
 for(let t=10;t<=25;t++)step(t,one)
 assert.equal(layer.count[4],1)
 assert(A.signal(tank,one)[4]>0)
 assert(A.signal({...tank,signals:false},one).slice(4).every(v=>v===0))
 assert.equal(A.signal({...tank,t:28},one),null)
 step(28,one)
 assert(!layer.body.items.some(item=>item.k>3))
 assert.equal(layer.body.t,28)
 tank.memory=false
 step(29,one)
 assert.equal(one.fly.association,undefined)
}
const active=E.start('small',true,'connected-sparse','fork','tracks')
A.enable(active)
assert(active.basins.every(b=>b.fly.association===2048))
for(let i=0;i<32;i++)T.advance(active)
const residents=active.basins.flatMap(p=>p.cells)
assert(residents.some(c=>c.fly.association?.count[0]>0))
assert(residents.filter(c=>c.hunter).every(c=>!c.fly.association))
const saved=JSON.parse(JSON.stringify(active))
A.enable(saved)
for(let i=0;i<12;i++){T.advance(active);T.advance(saved)}
assert.equal(JSON.stringify(active)===JSON.stringify(saved),true)
console.log('Sensor input, erasure, private inheritance, call delay, interrupted windows and connected reload passed')
