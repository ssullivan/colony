'use strict'
const assert=require('node:assert/strict')
const T=require('./temporal'),D=require('./dreaming'),S=require('./skepticism'),L=require('./skeptic-trial')
{
 const w=D.tide('test','shift')
 for(let t=0;t<7200;t++){
  const sky=D.weather(w),offset=t%400-300,lead=t>=2400&&t<4800?265:120
  assert.equal(sky.cue>0,offset>=-lead&&offset<65-lead)
  assert.equal(sky.on,offset>=0&&offset<65)
  D.advance(w)
 }
}
{
 const s=S.create('adaptive'),fixed=S.create('fixed')
 for(let age=8;age<=800;age+=8){
  const t=age%400
  S.observe(s,age,t>=176&&t<240,t>=296&&t<360)
 }
 assert.equal(s.period,400);assert.equal(s.delay,120);assert.equal(s.width,64)
 S.observe(s,840,true,false)
 const early=S.issue(s,848,.9)
 assert(early.values[1]>.8&&early.values[2]<.1)
 for(let age=968;age<1040;age+=8){
  S.confirm(s,early,0,age)
  S.confirm(fixed,early,0,age)
 }
 assert(s.changes>0&&s.last>=960)
 assert(S.weights(s)[2]>.8)
 assert.deepEqual(S.weights(fixed),[1/3,1/3,1/3])
 assert.equal(fixed.changes,0)
 assert(S.issue(s,976,.1).values[2]>.45)
 for(let i=0;i<200;i++)S.confirm(s,{value:.1,values:[0,1,1]},0,1040+8*i)
 assert(S.weights(s)[0]>.9)
 assert(Math.abs(S.weights(s).reduce((a,b)=>a+b)-1)<1e-10)
 assert.equal(s.history.length,100)
}
{
 const c=S.equip(L.founder('coral')).cells[0],s=c.mind.reason
 const sky={on:false,hazard:false,cue:.9}
 for(c.age=1;c.age<128;c.age++)D.update(c,sky,0,2,false)
 assert.equal(s.seen,0)
 const issued=structuredClone(c.mind.pending[0].reason)
 D.update(c,{...sky,on:true},0,2,false)
 assert.equal(s.seen,1)
 assert.equal(c.mind.error,(issued.value-1)**2)
 assert.deepEqual(s.loss,issued.values.map(v=>(v-1)**2))
 const before=structuredClone(s)
 c.age=136;c.asleep=true
 D.update(c,{...sky,cue:0},0,2,false)
 assert.deepEqual(s,before)
}
{
 const p=S.equip(L.founder('coral'))
 const control=L.founder('coral')
 T.step(p);T.step(control)
 assert(Math.abs(control.cells[0].e-p.cells[0].e-S.fee)<1e-10)
 for(let i=0;i<550;i++)T.step(p)
 const copy=JSON.parse(JSON.stringify(p))
 let born=false
 for(let i=0;i<1000;i++){
  T.step(p);T.step(copy)
  for(const c of p.cells)if(!c.age){
   born=true
   assert.deepEqual(c.mind.reason,S.create('adaptive'))
  }
 }
 assert(born)
 assert.deepEqual(p,copy)
 const parent=p.cells[0],before=structuredClone(parent)
 const probe=L.newborn(parent.g)
 assert.deepEqual(probe.g,parent.g)
 assert.equal(probe.mind.rate,.04+.31*parent.g.clock[0])
 assert.equal(probe.mind.fade,.001+.029*parent.g.clock[1])
 assert.equal(probe.mind.n,0)
 const test=L.test(probe,'both')
 let result
 do result=test.next();while(!result.done)
 assert.deepEqual(parent,before)
 assert.equal(probe.age,0)
 assert.equal(result.value.adaptive[6].n,64)
 assert.equal(result.value.off[0].n,35)
}
const data=require('./skeptic-results.json'),live=require('./skeptic-live.json')
assert.equal(data.size,12)
assert.deepEqual(data.runs.map(r=>r.seed),L.seeds)
assert.equal(live.length,18)
for(const r of data.runs)for(const mode of L.modes){
 assert(live.some(t=>t.mode===mode&&t.seed===r.seed&&(t.ticks===14400||!t.living)))
 for(const world of L.worlds){
  const rows=r[world][mode]
  assert.equal(rows.length,18)
  assert.deepEqual(rows.slice(0,6),r.steady[mode].slice(0,6))
  for(const a of rows){
   assert(a.n>0&&a.loss>=0&&a.loss<=a.n)
   assert(a.safe===65*data.size&&a.visits<=a.safe&&a.idle<=a.dry&&a.misses<=data.size)
   if(mode!=='adaptive')assert.equal(a.alarms,0)
  }
 }
}
console.log('Timing, trust shifts, delayed outcomes, sleeping, cost, inheritance, saves, genome isolation and paired controls passed')
