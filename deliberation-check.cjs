'use strict'
process.env.COLONY_WIDTH='1440'
const assert=require('node:assert/strict')
const F=require('./frontier'),T=require('./passage'),D=require('./deliberation'),L=require('./life-history')
const w=F.start('delta','deliberate'),p=w.basins[0],c=structuredClone(p.cells[0])
const target={strength:.71,front:.8,side:.6,z:0,dist:30,taste:.3}
const action=()=>({inputs:Array(12).fill(0),targets:[target,{...target,side:-.6}],meal:-1,
 integration:{next:{asleep:false},sky:{}},turn:0,thrust:.5,dive:0})
const d=c.deliberation
const empty=structuredClone(c)
for(const extra of [{evade:true},{withdraw:true},{surfacing:true},{startled:true},{warning:{acting:true}},
 {impact:{index:1}},{release:{index:1}},{grip:{lift:true}},{alarm:true},{victim:target}]){
 const a={...action(),...extra}
 D.plan(p,c,a)
 assert(!a.review102)
}
for(const k of ['memory','forecast']){
 const a=action()
 D.plan({...p,[k]:false},c,a)
 assert(!a.review102)
}
const a=action()
D.plan(p,c,a)
const s=D.sense(c,a)
const plan=D.review(c,action(),s,false,8)
assert.equal(plan.rounds.length,4)
assert.equal(plan.last.length,4)
assert.deepEqual(c,empty)
const best=a.review102.selected
for(const k of Object.keys(best.m))assert.equal(a[k]??0,best.m[k])
const energy=c.e
L.loop.commit(p,c,a)
D.commit(p,c,a)
assert.equal(d.lessons,0)
assert(Math.abs(energy-c.e-a.thought.passes*(.0002*a.thought.tokens+.00013*4))<1e-9)
assert.deepEqual(d.pending.predicted,best.predicted)
const learned=()=>[...d.model.flat(),...d.judge,...d.memory.flat()]
assert(learned().every(x=>x===0))
D.moved(c,a)
const painful={...action(),hurt:{severity:1},withdraw:true,targets:[]}
D.commit(p,c,painful)
assert.equal(d.lessons,1)
assert.equal(d.stored,1)
assert.equal(d.comparison.actual[2],1)
assert.equal(d.comparison.actual[3],1)
for(const x of [d.model.flat(),d.judge,d.memory.flat(),D.sense(c,a).recall])assert(x.some(v=>v!==0))
const before=learned()
D.commit({...p,frozen:true},c,action())
assert.deepEqual(learned(),before)
assert.equal(d.pending,null)
const child=structuredClone(c)
L.hatch(p,child,c)
assert.deepEqual(child.deliberation,empty.deliberation)
assert.notEqual(child.loop100.genes,c.loop100.genes)
assert.deepEqual(child.loop100.genes,c.loop100.genes)
D.commit({...p,memory:false},c,action())
assert.deepEqual(c.deliberation,empty.deliberation)
// Replay a real repeated decision with identical inputs and the same number
// of rounds. Only blank the predicted return message. No extra sea ticks.
const counts={views:0,repeated:0,revised:0,alternative:0,motor:0}
const observer={deposits(){},decision(p,c,a){
 const r=a.review102
 if(!r)return
 counts.views++
 const base={...a,...r.last.find(x=>x.id===0).m}
 const scene=D.sense(c,a),n=r.rounds.length
 assert(n>=1&&n<=4)
 assert(r.last.length>=2&&r.last.length<=4)
 const check=D.review(c,base,scene,false,n)
 assert.deepEqual(check.last,r.last)
 const control=D.review(c,base,scene,true,n)
 assert.deepEqual(control.first,r.first)
 if(n===1)return
 counts.repeated++
 if(r.first.id!==r.selected.id)counts.revised++
 if(control.selected.id!==r.selected.id)counts.alternative++
 if(Object.keys(r.selected.m).some(k=>Math.abs(control.selected.m[k]-r.selected.m[k])>.01))counts.motor++
}}
for(let i=0;i<200;i++)T.advance(w,null,observer)
assert(counts.repeated>0&&counts.motor>0)
console.log('Same views, matched passes in the focus region',counts)
const twin=structuredClone(w)
T.advance(w);T.advance(twin)
const brains=w=>w.basins.flatMap(b=>b.cells.map(c=>[c.id,c.e,c.x,c.y,c.z,c.deliberation]))
assert.deepEqual(brains(w),brains(twin))
console.log('Safety, budget, executed stroke, surprise, memory, privacy and replay passed')
