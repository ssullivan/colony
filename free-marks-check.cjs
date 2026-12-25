'use strict'
const assert=require('node:assert/strict'),{setup}=require('./coast-study.cjs')
const M=require('./free-marks'),N=require('./nests'),P=require('./pond'),T=require('./passage')
const w=setup('delta'),[p]=w.basins,cells=w.basins.flatMap(q=>q.cells)
assert.equal(cells.length,36)
assert.equal(cells.filter(c=>c.hunter).length,6)
assert(w.basins.every(b=>b.nursery.guard===320&&b.nursery.capacity===b.cells.length+2))
const [c,d]=p.cells.filter(c=>!c.hunter)
const body={integration:{sky:{hazard:false},next:{asleep:false}},range:85,meal:-1}
const b=p.nests.sites[0]
const scene=p.nests.objects.slice(0,3).map(o=>N.relative(c,b,o))
const x=M.encode(scene),rotate=scene.map(o=>({front:o.side,side:-o.front})).reverse()
assert(M.encode(rotate).every((v,i)=>Math.abs(v-x[i])<1e-10))
assert.equal(M.value(undefined,x),0)
const glimpse={...body,layout:{x,handles:[0,1,2]}}
const test=structuredClone(p),[reader,other]=test.cells.filter(q=>!q.hunter)
M.finish(test,reader,glimpse)
assert(!reader.temporal.mind.social.w.layout)
for(let j=0;j<5;j++)M.finish(test,reader,body)
M.finish(test,reader,{...body,swallowed:true})
const weights=reader.temporal.mind.social.w.layout
assert(M.value(weights,x)>0)
assert(!other.temporal.mind.social.w.layout)
M.finish(test,other,{...glimpse,integration:{sky:{hazard:true}}})
assert(M.value(other.temporal.mind.social.w.layout,x)<0)
const draw=()=>{let n=0;return ()=>((n+=.223)%1)}
const pick=sign=>M.propose(scene.slice(1),weights,sign,draw())
assert.notEqual(pick(-1).i,pick(1).i)
test.memory=false
M.finish(test,reader,body)
assert(!reader.temporal.mind.social.w.layout)
// A real mouth release inside the old nest radius must stay loose and sink
// without snapping to the rim or granting cover.
const tray=structuredClone(p),fish=tray.cells.find(q=>!q.hunter),s=tray.nests,o=s.objects[0]
Object.assign(fish,{x:b.x-12,y:b.y+1,z:b.z-3,a:0,pitch:0})
Object.assign(o,N.lip(tray,fish))
assert(N.load(tray,fish,0))
fish.y+=4
const lip=N.lip(tray,fish)
N.release(tray,fish)
for(let t=0;t<12;t++)N.tick(tray)
assert(o.settled&&o.author===fish.id&&o.bed===null)
assert.deepEqual([o.x,o.y,o.z],[lip.x,lip.y,b.z])
assert(!N.cover(tray,fish))
assert.equal(s.finished,0)
const limits=structuredClone(p),[young,old,starved]=limits.cells.filter(q=>!q.hunter)
Object.assign(young,{age:5999,e:92})
Object.assign(old,{age:11999,e:92})
starved.e=.000001
P.step(limits)
assert(limits.cells.includes(young)&&!limits.cells.includes(old)&&!limits.cells.includes(starved))
assert.deepEqual(limits.nursery.deaths,{age:1,energy:1,hunted:0})
const crowded=structuredClone(p)
crowded.nursery.capacity=crowded.cells.length+1
for(const q of crowded.cells){q.e=200;q.age=600}
P.step(crowded)
assert.equal(crowded.cells.filter(q=>q.due).length,1)
const preview=JSON.stringify(p.nests)
P.decide(p,c)
assert.equal(JSON.stringify(p.nests),preview)
assert(!d.temporal.mind.social.w.layout)
// Real Combined water, senses and motor loop. No interventions in this run.
for(let i=0;i<120;i++)T.advance(w)
assert(w.basins.some(q=>q.nests.drops>q.nests.spills))
for(const q of w.basins){
 assert.equal(q.nests.lifts-q.nests.drops,q.nests.objects.filter(o=>o.held!=null).length)
 assert(q.cells.every(o=>Number.isFinite(o.x+o.e+o.y+o.z)))
}
const copy=JSON.parse(JSON.stringify(p))
P.step(p);P.step(copy)
assert(JSON.stringify(p.nests)===JSON.stringify(copy.nests))
console.log('Extended life, deaths, brood limit, free release, private learning, erasure, real swimming and reload passed')
