'use strict'
const assert=require('node:assert/strict')
const T=require('./temporal'),M=require('./metaclock'),R=require('./revision-trial')
const make=mode=>T.create('lagoon',true,mode)
assert(!make().cells[0].mind)
const active=make('adaptive'),fixed=make('fixed')
assert.deepEqual(active.cells,fixed.cells)
{
 const c=structuredClone(active.cells[0]),m=c.mind
 c.asleep=true
 const before=m.x
 for(let i=0;i<10000;i++)M.advance(c,0)
 assert(Math.abs(Math.hypot(m.x,m.y)-1)<1e-10)
 assert.notEqual(m.x,before)
 c.asleep=false
 for(c.age=1;c.age<=M.horizon;c.age++)assert.equal(M.observe(c,false,true),null)
 assert.equal(m.n,0)
 c.age=M.horizon+M.interval
 const first=m.pending[0].value
 assert.equal(M.observe(c,true,true),(1-first)**2)
 assert.equal(m.n,1)
 c.age+=M.interval;c.asleep=true
 assert.equal(M.observe(c,false,true),null)
 assert.equal(m.n,1)
}
{
 // The final third must never train the replayed model. Only those
 // labels differ from the initial prediction, which should stay at .16.
 const m=structuredClone(active.cells[0].mind)
 m.records=Array.from({length:15},(_,i)=>({x:[i>=10?1:0,1,0,0,0,0,0,0],label:i>=10?1:.16}))
 const prior=m.rate,weights=m.w.slice()
 assert(Math.abs(M.validate(m,.4,.02)-.84**2)<1e-12)
 assert(M.revise(m)>0)
 assert(!m.last.accepted&&m.rate===prior)
 assert.deepEqual(m.w,weights)
 assert.equal(m.records.length,0)
 assert.equal(M.revise(m),0)
}
const starts=[]
for(let i=1;i<R.end;i++)if(R.on(i)&&!R.on(i-1))starts.push(i)
assert.deepEqual(starts,[300,700,1100,1500,1900,2300,2780,3180,3580,3980,4380,4780])
for(let i=0;i<680;i++){T.step(active);T.step(fixed)}
assert(active.cells.some(c=>c.mind.kept>0))
assert(active.cells.some(c=>c.mind.attempts>c.mind.kept))
assert(active.stats.some(s=>s.fees>0))
assert(fixed.cells.every(c=>c.mind.attempts===0))
assert(fixed.stats.every(s=>s.fees===0))
for(const c of fixed.cells)assert.equal(c.mind.rate,.04+.31*c.g.clock[0])
const restored=JSON.parse(JSON.stringify(active))
for(let i=0;i<900;i++){T.step(active);T.step(restored)}
assert.deepEqual(active,restored)
assert(active.cells.some(c=>c.gen>0))
for(const {mind:m} of active.cells){
 assert(m.pending.length<=15&&m.records.length<=96&&m.forecast>=0&&m.forecast<=1)
 if(m.last)assert.equal(m.last.accepted,m.last.proposal+.0001<m.last.baseline)
}
const report=R.run('lagoon'),recorded=require('./revision-results.json').runs[0]
assert.deepEqual(report.windows,recorded.windows)
assert.equal(report.attempts,recorded.attempts)
console.log('Clock, delayed outcomes, validation split, acceptance, fees, inheritance, schedule, replay and trial results passed')
