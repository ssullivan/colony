'use strict'
const assert=require('node:assert/strict')
const {create}=require('./personal-study.cjs'),N=require('./anemones'),D=require('./dialect')
const Q=require('./inquiry'),T=require('./inquiry-trial'),P=require('./passage')
const {sea}=require('./inquiry-study.cjs')
const w=create('delta'),p=w.basins[0],fish=p.cells.find(c=>!c.hunter)
const before=JSON.stringify(w)
const run=(mode,shift)=>T.run(p,fish,mode,shift)
const tap=run('tap'),near=run('near'),full=run('visit'),usual=run('passive'),late=run('tap',true)
assert.deepEqual(tap.path,late.path)
assert.deepEqual(tap.path,full.path)
assert.deepEqual(near.path,usual.path)
assert.equal(tap.energy,-1)
assert.equal(near.energy,-1)
assert.equal(full.energy,-10)
assert.equal(usual.energy,10)
assert(tap.pulse>.15&&tap.pulse<full.pulse&&!late.pulse)
assert(tap.answered&&full.answered&&late.answered&&!near.answered&&!usual.answered)
assert(tap.next.visit&&full.next.visit&&!late.next.visit&&!near.next.visit&&!usual.next.visit)
assert.equal(tap.next.risk,full.next.risk)
assert(late.next.risk>near.next.risk&&near.next.risk>tap.next.risk)
assert.equal(JSON.stringify(w),before)
assert.throws(()=>Q.enable(w,'tap'),/tail/)
assert.throws(()=>Q.enable(w,'bad'),/rule/)
const tank=()=>T.prepare(p,fish,'tap')
function stroke(q,edit){
 const c=q.cells[0],a=T.action()
 edit?.(q,c,a)
 N.plan(q,c,a)
 return a
}
for(const edit of [
 q=>q.frozen=true,q=>q.memory=false,q=>q.forecast=false,q=>q.reinforce=false,q=>q.pain.mode='off',
 (q,c,a)=>a.targets.push({dist:10}),(q,c,a)=>a.integration.next.asleep=true,
 (q,c,a)=>a.warning={peak:.2},(q,c,a)=>a.hurt={levels:[.2]},(q,c,a)=>a.evade=true,
 (q,c,a)=>a.route=true,(q,c)=>c.body.hunger=.85,(q,c)=>c.body.distress=.2,
 (q,c)=>c.age+=D.span,(q,c)=>c.anemone.context.dialect.by[1].weight=.7,
 q=>q.anemones.beds[0].shut=q.t+10,q=>q.anemones.beds[0].x=200
])assert(!stroke(tank(),edit).inquiry,String(edit))
assert(!Q.select({mode:'tap',color:0},[{kind:0,risk:.51,range:12}]))
const q=tank(),c=q.cells[0],a=stroke(q)
assert.equal(a.inquiry.target,0)
assert(!Q.commit(c,{...a,withdraw:true}))
N.contact(q,c,a)
c.age++
assert.deepEqual(stroke(q),stroke(JSON.parse(JSON.stringify(q))))
const m=c.anemone.context.query
assert.equal(m.attempts,1)
assert(stroke(q).inquiry)
c.age=m.active.until
assert(!stroke(q).inquiry)
c.age=m.next
assert(stroke(q).inquiry)
Q.enable({basins:[q]},'passive')
assert(!m.active&&!stroke(q).inquiry)
const s=tank(),g=s.cells[0],o=s.anemones.beds[0]
g.x=o.x-8;g.y=o.y+3
N.contact(s,g,stroke(s))
assert.equal(o.shut,s.t+120)
assert.equal(g.anemone.probe.side,-1)
assert.equal(g.anemone.context.query.resolved,1)
assert.equal(g.anemone.context.dialect.later,1)
assert(!g.anemone.context.dialect.wait[0])
N.contact(s,g,stroke(s))
assert.equal(g.anemone.visits,1)
const world=sea('replay','tap')
for(let i=0;i<35;i++)P.advance(world)
const copy=JSON.parse(JSON.stringify(world))
for(let i=0;i<10;i++){P.advance(world);P.advance(copy)}
assert(JSON.stringify(world)===JSON.stringify(copy))
console.log('Matched routes, pain, transfer, reversal, safety, closure, cooldown and saved sea replay passed')
