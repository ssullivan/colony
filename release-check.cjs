'use strict'
const assert=require('node:assert/strict'),{stroke}=require('./release-record.cjs')
const W=require('./wayfinding'),E=require('./expanse-check.cjs'),P=require('./passage')
const I=require('./impact'),R=require('./release-touch'),examples=require('./release-examples')
const w=E.start('long',true,'skin-check','fork','tracks')
assert.throws(()=>W.enable(w,'skin'),/touch and visual motion/)
require('./optic').enable(w,'split')
require('./ledges').enableBank(w)
W.enable(w,'skin')
const p=w.basins[0],c=p.cells.find(c=>!c.hunter),e=examples[0]
const a={turn:.1,thrust:.5,pitch:0,dive:0,bank:.2,meal:-1}
const before=JSON.stringify(p)
for(const q of R.options(a))assert(stroke(p,c,a,q).every(x=>x===0||x===1))
assert.equal(JSON.stringify(p)===before,true,'copy wrote to live water')
assert.equal(R.compare(e.x,e.cmd,e.delta).pick,2)
assert.equal(R.compare(e.x,e.cmd).pick,0)
const twin=structuredClone(c)
twin.hydro.touch.signal[2]=.44
assert.equal(R.reason(twin,a),'ready')
const original=JSON.stringify(twin),test={...a}
R.plan(p,twin,test)
assert(test.release)
assert.equal(JSON.stringify(twin),original)
for(const change of [{withdraw:true},{grazing:{}},{alarm:{}},{rest:true},{startled:true},{surfacing:true},
 {journey:{}},{shadow:{dodge:true}},{builder:{output:{}}},{impact:{index:3}},{integration:{next:{asleep:true}}}]){
 const q={...a,...change}
 R.plan(p,twin,q)
 assert(!q.release)
 assert.deepEqual(I.motor(q),I.motor(a))
}
for(const k of ['memory','reinforce','forecast','routes']){
 const q={...a}
 R.plan({...p,[k]:false},twin,q)
 assert(!q.release)
}
R.finish({...p,frozen:true},twin,test)
assert(!twin.imagine.skinDelta)
R.finish(p,twin,test)
assert(twin.imagine.skinDelta.some(x=>x!==0))
assert(!c.imagine.skinDelta)
assert.equal(p.release.lessons,1)
R.finish({...p,memory:false},twin,{})
assert(!twin.imagine.skinDelta)
// Check that the recorder reproduces the actual executed command at
// the same state, including wake impulses and yaw on a live fish.
const plan=R.plan,finish=R.finish,seen=new WeakMap()
let n=0
R.plan=(p,c,a)=>{
 plan(p,c,a)
 if(a.release)seen.set(a,{y:stroke(p,c,a,I.motor(a)),hits:c.pain.hits,bumps:c.rim.bumps})
}
R.finish=(p,c,a)=>{
 if(a.release){
  const {y,hits,bumps}=seen.get(a)
  assert.deepEqual(y,[+c.hydro.touch.raw.some(v=>v>0),+(c.pain.hits>hits),+(c.rim.bumps>bumps)])
  n++
 }
 finish(p,c,a)
}
for(let i=0;i<40;i++)P.advance(w)
assert(n>0)
const live=E.check(w)
assert(live.some(t=>t.imagine.skinDelta))
W.enable(w,'skinFixed')
assert(live.every(t=>!t.imagine.skinDelta))
for(let i=0;i<12;i++)P.advance(w)
assert(E.check(w).every(t=>!t.imagine.skinDelta))
assert(w.basins.every(b=>b.release.lessons===0))
W.enable(w,'impact')
assert(w.basins.every(b=>!b.release))
console.log(n,'live strokes matched copied outcomes. Private updates, erasure, safety and fixed control passed')
