'use strict'
const assert=require('node:assert/strict')
const T=require('./mirror-trial'),I=require('./mirror'),R=require('./turnover'),N=require('./anemones')
const P=require('./passage'),L=require('./lateral'),B=require('./thickets'),{create}=require('./personal-study.cjs')
const w=create('delta'),[p]=w.basins,c=p.cells.find(c=>!c.hunter)
const before=JSON.stringify(w),read=(...a)=>T.compare(p,c,...a)
const decisions=(...a)=>read(...a).map(o=>o.visit)
assert.deepEqual(decisions(2),[false,false,false,true,true])
assert.deepEqual(decisions(2,true),Array(5).fill(false))
assert.deepEqual(decisions(2,false,false,true),[false,false,false,true,false])
assert.deepEqual(decisions(2,false,false,false,true),Array(5).fill(false))
assert.deepEqual(decisions(2,true,false,false,true),[false,false,false,true,true])
for(const x of [read(0),read(2,false,true),read(2,true,true)]){
 assert(x.every(o=>o.risk===x[0].risk&&!o.visit&&o.first===1&&o.n===0))
}
const trained=T.train(p,c,2),m=trained.cells[0].anemone.context.mirror
assert.equal(m.samples,4)
assert.deepEqual(m.bins.map(r=>[r.n,r.hits]),[[0,0],[2,0],[0,0],[2,2]])
assert.equal(T.test(trained,'motion',true).first,T.test(trained,'motion',false).first)
assert.equal(T.test(trained,'motion',true).second,1)
assert.equal(T.test(trained,'motion',false).second,.75)
assert.equal(T.test(trained,'motion',true,true).held,null)
assert.equal(JSON.stringify(w)===before,true)
const action=()=>({integration:{next:{asleep:false}},range:100})
function prepare(){
 const tank=structuredClone(trained),[a,b]=tank.cells
 const s=tank.anemones
 s.tracks=[{viewer:a.id,neighbor:b.id,kind:2}]
 a.age++;b.age++
 R.finish(tank,new Map([[a,action()],[b,{...action(),startled:true}]]),N)
 assert.equal(s.follow.length,1)
 assert(!a.anemone.context.changes)
 return tank
}
function finish(q){
 const [a,b]=q.cells
 a.age++;b.age++
 R.finish(q,new Map([[a,action()],[b,action()]]),N)
 return a.anemone.context
}
const v=prepare(),copy=JSON.parse(JSON.stringify(v))
const ctx=finish(v)
assert.deepEqual(ctx,finish(copy))
assert.equal(ctx.mirror.last.held,false)
assert.equal(ctx.changes.seen,1)
// Changing chemistry after seeing a neighbor cannot affect its lesson.
const key=prepare()
key.anemones.sting=[1,3]
assert.deepEqual(finish(key),ctx)
const touched=prepare(),observer=touched.cells[0]
touched.anemones.beds=[{x:observer.x+8,y:70,z:60,kind:2,shut:0}]
N.contact(touched,observer,action())
const checked=finish(touched)
assert.equal(checked.changes.direct,1)
assert.equal(checked.changes.seen,0)
const frozen=prepare()
frozen.frozen=true
assert.equal(finish(frozen).mirror.watched,0)
const erased=prepare()
erased.memory=false
N.contact(erased,erased.cells[0],action())
assert(!finish(erased).mirror)
const lost=prepare()
lost.cells[1].x+=150
assert.equal(finish(lost).mirror.last.held,null)
assert.throws(()=>I.enable(w,'motion'))
L.enable(w);B.plant(N.enable(w,'faces'));I.enable(w,'motion');R.cycle(w)
for(let i=0;i<100;i++)P.advance(w)
assert(w.basins.some(b=>b.cells.some(o=>o.anemone.context.mirror?.watched)))
const replay=JSON.parse(JSON.stringify(w))
for(let i=0;i<12;i++){P.advance(w);P.advance(replay)}
assert(JSON.stringify(w)===JSON.stringify(replay))
N.enable(w,'pooled')
assert(w.basins.every(b=>!b.anemones.follow&&!b.anemones.mirror))
console.log('Same first view, recovery, masked snap, swapped memories, direct touch, cue privacy, freeze, erasure, occlusion and replay passed')
