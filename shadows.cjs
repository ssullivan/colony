'use strict'
const assert=require('node:assert/strict')
const S=require('./shadows'),T=require('./shadow-trial'),M=require('./mushroom')
const {sea}=require('./inquiry-study.cjs'),P=require('./passage'),{decide}=require('./pond')
const w=sea('penumbra-0','tap'),p=w.basins[0],fish=p.cells.find(c=>!c.hunter)
const before=JSON.stringify(fish)
const t=T.tank(fish),[c]=t.cells
const stage=(hunter,i)=>T.stage(t,0,hunter,i)
for(let i=-2;i<=8;i++){
 const a=stage(true,i)
 if(i===0){
  const neutral=stage(false,i)
  assert.deepEqual(a.shadow,neutral.shadow)
  assert.equal(a.integration.sky.hazard,false)
  assert.equal(a.shadow.q.code.length,M.winners)
  assert(!a.dodge)
 }
 S.commit(t,c,a)
 if(i<8)assert.equal(c.shadow.weights,null)
 if(i===7)assert(c.shadow.pending.hit)
 c.age++
}
assert.equal(c.shadow.samples,1)
assert.equal(c.shadow.last.y,1)
assert.equal(c.shadow.weights.filter(Boolean).length,26)
assert.equal(c.shadow.last.value,c.shadow.last.risk)
const [alarm,calm]=T.compare(fish)
assert(alarm.dodge&&!calm.dodge&&alarm.thrust<0&&alarm.turn<0)
assert.equal(alarm.motion,calm.motion)
assert.notDeepEqual(alarm.image.spots,calm.image.spots)
assert.equal(alarm.code.length,new Set(alarm.code).size)
const [first,second]=T.compare(fish,{swap:true})
assert(first.risk<second.risk&&second.dodge)
assert(T.compare(fish,{erase:true}).every(a=>a.risk===a.motion&&!a.dodge))
assert(T.compare(fish,{erase:true,growth:2}).every(a=>a.dodge))
const identical=T.compare(fish,{patterns:[3,3]})
assert.deepEqual(identical[0],identical[1])
assert.deepEqual(T.compare(fish,{shift:true})[0].code,M.encode(fish.fly.model,S.features(alarm.image,true)))
assert.equal(before,JSON.stringify(fish))

// Depth and shelter, peripheral vision, resolution and the world seam.
const o=t.cells[1],scan=()=>S.scan(t,c,90)
Object.assign(o,{hunter:false,x:c.x+135,y:c.y})
assert.equal(scan()[0].spots,null)
o.x=c.x-30
assert.deepEqual(scan(),[])
o.x=c.x+30
t.ledges={walls:[{x:195,y:100,boxes:[[190,200,95,105,45,65]]}]}
assert.deepEqual(scan(),[])
o.z=120
assert(scan()[0].down>0)
Object.assign(c,{x:950});Object.assign(o,{x:20,z:c.z})
assert.equal(scan()[0].front,1)
assert.deepEqual(Object.keys(scan()[0]),['front','side','down','width','spots'])
assert.equal(S.attend([alarm.image],[calm.image]).growth,0)

const saved=c.shadow.weights.slice()
t.frozen=true
T.present(t,1,false)
assert.deepEqual(c.shadow.weights,saved)
assert.equal(c.shadow.pending,null)
t.memory=false
S.commit(t,c,stage(false,0))
assert.equal(c.shadow.weights,null)
assert.equal(c.shadow.samples,0)
const child={}
S.hatch(child)
assert.deepEqual(child.shadow,c.shadow)
assert.notEqual(child.shadow,c.shadow)

// Watch-only predictions must not influence a single body, RNG or other learner.
const control=sea('penumbra-0','tap')
assert.throws(()=>S.enable(w,'unknown'))
S.enable(w,'watch')
const initial=JSON.stringify(fish)
decide(p,fish)
assert.equal(JSON.stringify(fish),initial)
for(let i=0;i<18;i++){P.advance(w);P.advance(control)}
const omit=(k,v)=>k==='shadows'||k==='shadow'?undefined:v
assert(JSON.stringify(w,omit)===JSON.stringify(control,omit),'watch changed a trajectory')
assert(p.cells.some(c=>c.shadow.samples&&c.shadow.learned))
S.enable(w,'learn')
const resumed=JSON.parse(JSON.stringify(w))
for(let i=0;i<3;i++){P.advance(w);P.advance(resumed)}
assert(JSON.stringify(w)===JSON.stringify(resumed),'resume changed a trajectory')
const traveler=p.cells.find(c=>c.shadow.weights)
const weights=traveler.shadow.weights
Object.assign(traveler,{x:p.basin.x,y:p.basin.y,z:p.basin.z,crossedAt:-200})
traveler.shadow.pending={age:0};traveler.shadow.frame={age:0}
w.open=true;p.t=w.since+125
P.exchange(w)
assert(w.basins[1].cells.includes(traveler))
assert.equal(traveler.shadow.frame,null)
assert.equal(traveler.shadow.pending,null)
assert.equal(traveler.shadow.weights,weights)
S.enable(w,'off')
assert(w.basins.every(b=>!b.shadows&&b.cells.every(c=>!c.shadow)))
console.log('Visual access, delayed feedback, false twins, private learning, watch, restart and migration passed')
