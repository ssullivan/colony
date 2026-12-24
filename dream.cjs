'use strict'
const assert=require('node:assert/strict')
const T=require('./temporal'),D=require('./dreaming'),L=require('./dream-trial')
const make=(mode=2)=>T.create('lagoon',true,'dream',mode)
const a=make(),b=make(1)
assert.deepEqual(a.cells,b.cells)
assert.equal(a.cells[4].mind.w.length,12)
assert.equal(a.cells[0].g.reg.length,7)
const w=D.tide('lagoon')
assert.deepEqual(w,a.calendar)
const periods=new Set()
let skipped=false,weak=false,attack=false,lean=false
for(let t=0;t<24000;t++){
 const sky=D.weather(w)
 assert(w.t>=w.start&&w.t<w.start+w.period)
 assert(w.period>=300&&w.period<=600)
 periods.add(w.period)
 if(w.missing){assert(!sky.on);skipped=true}
 weak||=sky.cue>0&&sky.cue<1;attack||=sky.hazard;lean||=sky.west<1
 D.advance(w)
}
assert(periods.size>=4&&skipped&&weak&&attack&&lean)
const constant=D.tide('lagoon','regular')
for(let t=0;t<2000;t++){
 assert.equal(D.weather(constant).on,T.bloom(t))
 D.advance(constant)
}
{
 const list=Array.from({length:16},(_,i)=>({x:[1,0,0,0,0,0,0,0,1,0,0,0],label:+(i===6),t:i*8}))
 const saved=structuredClone(list)
 assert.equal(D.imagine(list,2,0).label,1)
 assert.equal(D.imagine(list,10,1).label,1)
 assert.equal(D.imagine(list,6,2).x[8],.2)
 assert.equal(D.imagine(list,6,3).label,0)
 const threat=D.imagine(list,6,4)
 assert.equal(threat.label,0);assert.equal(threat.x[9],1)
 assert.deepEqual(list,saved)
 list[6].t++
 assert.equal(D.imagine(list,2,0).label,0)
}
{
 // Launch a trial with old forecasts in flight. No pre-launch label counts.
 const c=structuredClone(a.cells[0]),m=c.mind,sky={on:true,hazard:false,cue:0}
 for(c.age=1;c.age<=300;c.age++)D.update(c,sky,0,2,false)
 c.asleep=true
 const prior=m.w.slice()
 assert(D.update(c,sky,0,2,false)>0)
 assert.deepEqual(m.w,prior)
 assert(m.trial&&m.dreams===1&&m.trace.length)
 c.asleep=false
 for(++c.age;c.age<424;c.age++)D.update(c,sky,0,2,false)
 assert.equal(m.trial.n,0)
 D.update(c,sky,0,2,false)
 assert.equal(m.trial.n,1)
 for(const accept of [true,false]){
  const twin=structuredClone(c),t=twin.mind.trial
  twin.asleep=true;twin.age=8*Math.ceil((t.since+1200)/8);t.n=50;t.base=10;t.score=accept?8:11;t.positive=1
  const expected=(accept?t.w:twin.mind.w).slice()
  D.update(twin,sky,0,2,true)
  assert.equal(twin.mind.last.accepted,accept)
  assert.deepEqual(twin.mind.w,expected)
 }
 c.asleep=true;c.age=8*Math.ceil((m.trial.since+2400)/8);m.trial.positive=0
 D.update(c,sky,0,2,true)
 assert(!m.last.accepted&&!m.last.enough)
}
for(let j=0;j<720;j++){T.step(a);T.step(b)}
assert(a.cells.some(c=>c.mind.trial))
assert(b.cells.every(c=>c.mind.trace.every(e=>e.real===e.imagined)))
const restored=JSON.parse(JSON.stringify(a))
for(let j=0;j<1800;j++){T.step(a);T.step(restored)}
assert.deepEqual(a,restored)
assert(a.cells.some(c=>c.gen>0))
assert(a.cells.some(c=>c.mind.attempts>0))
assert(a.cells.every(c=>c.mind.episodes.length<=160&&c.mind.episodes.every(e=>c.age-e.t<=D.span(c))))
assert(a.cells.every(c=>c.g.reg.every(x=>x>=0&&x<=1)))
assert(a.stats.every(s=>s.transitions<=s.exposed))
{
 const c=a.cells[0],before=structuredClone(c),s=L.merge([]).groups[0].tests[0]
 L.testCopy(c,7,s)
 assert.equal(s.ticks,1200);assert.equal(s.n,135);assert.equal(s.blooms,3)
 assert.deepEqual(c,before)
}
const job=L.study('lagoon',1)
let output
do output=job.next();while(!output.done)
const report=output.value
assert.equal(report.count,1)
assert.equal(report.groups[0].tests.length,8)
assert(report.groups.every(g=>g.tests.every(t=>t.n===135&&t.visits<=t.safe)))
assert(report.groups[2].fees>report.groups[1].fees&&report.groups[1].fees>report.groups[0].fees)
const ledger=require('./dream-results.json')
assert.deepEqual(L.merge(ledger.runs),ledger.total)
assert.equal(ledger.total.count,108)
console.log('Changing seasons, replay variations, future-only validation, inheritance, save continuity, isolation and stored totals passed')
