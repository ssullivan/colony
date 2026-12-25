'use strict'
process.env.COLONY_WIDTH='1440'
const assert=require('node:assert/strict'),W=require('./birth-weights'),F=require('./frontier')
const L=require('./life-history'),B=L.loop,C=require('./place-cells'),A=require('./anemones')
const {probe}=require('./instinct-test.json')
assert.equal(W.block.length,384)
assert.equal(W.head.length,8)
assert.deepEqual(W.permutation.slice().sort((a,b)=>a-b),Array.from({length:384},(_,i)=>i))
// Exact axis order, tied projections, RMS epsilon and readout in both runtimes.
const x=new Float64Array(probe.tokens.flat())
for(const expected of probe.scores){
 B.block(x,W.block)
 for(const [j,score] of expected.entries()){
  const output=Math.tanh(W.head.reduce((s,v,i)=>s+v*Math.tanh(x[(j+1)*8+i]),0))
  assert(Math.abs(output-score)<1e-5)
 }
}
const w=F.start('delta','trained'),p=w.basins[0],c=p.cells.find(c=>!c.hunter),b=c.loop100
for(const f of w.basins.flatMap(r=>r.cells)){
 assert.deepEqual(f.loop100.genes,W.block.concat(W.head))
 if(f!==c)assert.notEqual(b.genes,f.loop100.genes)
}
b.gate.w.fill(.4);b.w.fill(.4);b.plan.fill(.8)
const newborn={id:5555}
L.hatch(p,newborn,c)
assert.deepEqual(newborn.loop100.genes,b.genes)
assert(newborn.loop100.w.concat(newborn.loop100.gate.w,newborn.loop100.plan).every(n=>n===0))
const twin={id:newborn.id}
L.hatch({life100:{...p.life100,mode:'shuffled'}},twin,c)
assert.deepEqual(twin.loop100.genes,W.permutation.map(i=>W.block[i]).concat(W.head))
assert.deepEqual(newborn.loop100.gate,twin.loop100.gate)
const a={strideCue:{turn:0,front:6,side:0},inputs:Array(12).fill(0),pressure:c.body.pressure,
 thrust:1,dive:0,breath:0,ache:0,integration:{next:{asleep:false}},intake:16}
C.learn(p,c,a)
const m=c.places.cells
assert(C.tokens(m,a.pressure).some(t=>t[7]===1))
a.intake=0
A.enable({basins:[p]},'learn',4)
const polyp=p.anemones.beds.find(o=>p.anemones.sting.includes(o.kind))
Object.assign(c,{x:polyp.x-1,y:polyp.y,z:polyp.z})
A.contact(p,c,a)
assert(a.feltSting)
C.learn(p,c,a)
a.feltSting=false
a.strideCue.front=0;a.face={near:true}
for(let i=0;i<34;i++)C.learn(p,c,a)
a.strideCue.front=6
for(let i=0;i<4;i++)C.learn(p,c,a)
const tokens=C.tokens(m,a.pressure)
assert.deepEqual(tokens.map(t=>t[7]),[1,-1,-.5])
assert(tokens.every(t=>t[6]<1&&t.every(Number.isFinite)))
a.thought={aim:{side:0,front:1,z:0,dist:5}}
a.strideCue.turn=Math.PI/2
B.carry(p,c,a)
assert(Math.abs(b.plan[0]+1)<1e-6)
const t={}
B.compare(c,[{front:1,side:0,z:0,dist:6,taste:0,strength:.8}],4,c.memory,t)
assert(t.plan&&t.recalled&&t.tokens===6)
const empty={}
B.compare(c,[{front:1,side:0,z:0,dist:6,taste:0,strength:.8}],4,null,empty)
assert(!empty.plan&&!empty.recalled&&empty.tokens===2)
delete a.thought
for(let i=0;i<20;i++)B.carry(p,c,a)
assert(b.plan[3]<.12)
a.thought={leaders:[0,1,0,1],passes:4,tokens:3,grad:Array(9).fill(0),bucket:2}
a.targets=[{},{}]
B.commit(p,c,a)
assert.deepEqual(b.gate.compared,[1,1,1])
assert.deepEqual(b.gate.flips,[1,0,1])
assert.equal(b.gate.revised,1)
console.log('PyTorch parity, shuffled block, private newborn weights, real sting, meal and blocked memories, heading, decay, and per-pass choices passed')
