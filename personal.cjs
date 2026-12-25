'use strict'
const assert=require('node:assert/strict')
const P=require('./pond'),T=require('./passage'),D=require('./personal'),I=require('./imagination')
const {create}=require('./personal-study.cjs')
const N=require('./pain'),G=require('./pursuit'),{habitat}=require('./reach.cjs')
const w=create('delta'),p=w.basins[0],fish=p.cells.find(c=>!c.hunter)
const same=(a,b)=>assert(JSON.stringify(a)===JSON.stringify(b))
{
 const c=structuredClone(fish),pool={...p,personal:{...p.personal}}
 const state=JSON.stringify(w)
 const a=P.decide(pool,c)
 const s=D.scene(pool,c,a)
 assert.equal(s.x.length,22)
 assert.equal(s.z.length,6)
 const before=D.predict(c.personal,s,1)
 const old=structuredClone(before)
 for(let t=0;t<24;t++){
  const y=s.trend.slice();y[1]=.92
  D.settle(c,c.personal,{...D.predict(c.personal,s,1),s,start:t},y,false)
 }
 assert(D.predict(c.personal,s,1).value[1]>.7)
 assert(D.predict(c.personal,s,1).value[1]>D.predict(c.personal,s,2).value[1])
 assert(c.personal.worst&&c.personal.history.length===6)
 assert.equal(c.personal.samples,24)
 assert.equal(fish.personal.samples,0)
 assert.deepEqual(before,old)
 const frozen=structuredClone(c.personal)
 D.settle(c,c.personal,{...old,s,start:0},s.now,true)
 assert.deepEqual(frozen,c.personal)
 D.hatch(c)
 assert.deepEqual(c.personal,fish.personal)
 assert(state===JSON.stringify(w))
}
{
 const c=structuredClone(fish),pool={...p,personal:{...p.personal}}
 const a=P.decide(pool,c)
 a.integration.next.asleep=false
 a.integration.sky.hazard=false
 const s=D.scene(pool,c,a)
 a.personal={s,options:[D.predict(c.personal,s,0)],base:0,best:0}
 a.imaging={arm:0}
 pool.t=1;D.commit(pool,c,a)
 const saved=structuredClone(c.personal.queue[0].value)
 delete a.personal;delete a.imaging
 for(let t=2;t<=9;t++){
  pool.t=t;c.age++
  a.interrupt=t===3?'danger':''
  a.integration.sky.hazard=t===3
  D.commit(pool,c,a)
 }
 const r=c.personal.history[0]
 assert.equal(r.stop,'danger')
 assert.equal(r.y[4],1)
 assert.deepEqual(r.value,saved)
 assert.equal(pool.personal.interrupted,1)
 assert.equal(pool.personal.observed,1)
 assert.equal(c.personal.queue.length,1)
 a.integration.next.asleep=true
 D.commit(pool,c,a)
 assert.equal(pool.personal.slept,1)
 assert(!c.personal.queue.length)
 const trace={kind:1,scent:[.1,.3,.25,.4],age:74}
 D.meal(c,{mouthPrior:.18,sample:3},1,trace)
 const prior=structuredClone(trace.personal)
 D.digest(c,trace,.7,-.5)
 assert.deepEqual(trace.personal,prior)
 assert.equal(c.personal.taste.samples,.7)
 assert.equal(D.meals(c.personal.taste)[0].value,prior.value)
 assert(c.personal.taste.w.some(Boolean))
 pool.memory=false;D.commit(pool,c,a)
 assert(!c.personal.samples&&!c.personal.taste.samples)
}
{
 const c=structuredClone(fish),pool={...p,personal:{...p.personal,mode:'plan'}}
 const a=P.decide(pool,c)
 c.personal.fit[2]=10
 c.personal.local[1*6]=.98
 const q={predictions:[0,1,2],arm:0}
 D.propose(pool,c,a,q)
 assert.notEqual(q.arm,0)
 const explore={predictions:[0,1,2],arm:0,explore:true}
 D.propose(pool,c,a,explore)
 assert.equal(explore.arm,0)
 const urgent={predictions:[0,1,2],arm:0}
 D.propose(pool,c,{...a,alarm:true},urgent)
 assert.equal(urgent.arm,0)
 assert(I.reason(c,{...a,evade:true}))
}
const control=G.enable(N.enable(habitat('delta')),'blend')
const strip=v=>JSON.stringify(v,(key,x)=>key==='personal'?undefined:x)
for(let j=0;j<96;j++){T.advance(w);T.advance(control)}
assert(strip(w)===strip(control))
const old=strip(control)
D.enable(control,'plan')
assert(strip(control)===old)
for(let j=0;j<64;j++)T.advance(control)
const replay=JSON.parse(JSON.stringify(control))
for(let j=0;j<10;j++){T.advance(control);T.advance(replay)}
same(control,replay)
for(const b of control.basins)for(const c of b.cells){
 const m=c.personal
 assert(m.queue.length<=3&&m.history.length<=6&&D.meals(m.taste).length<=5)
 assert(m.common.concat(m.local,m.fit,m.loss,m.taste.w).every(Number.isFinite))
}
console.log('Eight-tick credit, frozen prediction, alarm interrupts, missing observations, taste, no steering drift, save recovery and replay passed')
{
 const J=require('./imagination-trial')
 const source=create('delta'),id=source.basins[0].cells.find(c=>c.id===2).id
 const baseline=JSON.stringify(source)
 for(const arm of [0,1,2]){
  const b=J.begin(source,id,arm)
  for(let j=0;j<14;j++)if(!b.step())break
  assert.equal(b.choice().arm,arm)
  assert.equal(b.result.personal.value.length,10)
  assert.equal(b.result.personal.y.length,10)
 }
 assert(baseline===JSON.stringify(source))
 console.log('Three independent movement copies preserved the source and measured their personal predictions')
}
