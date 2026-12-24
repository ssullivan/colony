'use strict'
const assert=require('node:assert/strict')
const T=require('./temporal'),C=require('./calibration'),D=require('./dreaming'),L=require('./dream-trial')
const make=()=>D.calibrate(T.create('lagoon',true,'dream'),true)
{
 const cal=C.create(),x=Array(12).fill(0)
 x[8]=1
 for(let i=0;i<100;i++){
  const issued=C.estimate(cal,x,0)
  assert(issued.value>=0&&issued.value<=1)
  C.confirm(cal,issued,1)
  const weights=C.weights(cal)
  assert(weights.every(w=>w>=.04))
  assert(Math.abs(weights.reduce((a,b)=>a+b)-1)<1e-12)
 }
 assert(C.weights(cal)[0]<.05)
 x[8]=0
 const blank=C.estimate(cal,x,1)
 assert.deepEqual(blank.values,[1,.16,.16])
 const before=cal.tables.map(t=>t.bins[1][1])
 C.confirm(cal,blank,0)
 for(const [i,t] of cal.tables.entries())assert.equal(t.bins[1][1],t.decay*before[i])
}
{
 const c=make().cells[0],m=c.mind,sky={cue:1,on:false,hazard:false}
 for(c.age=1;c.age<128;c.age++)D.update(c,sky,0,2,false)
 assert.equal(m.cal.seen,0)
 const issued=m.pending[0].blend
 D.update(c,{cue:0,on:true,hazard:false},0,2,false)
 assert.equal(m.cal.seen,1)
 assert.deepEqual(m.cal.loss,issued.values.map(v=>(1-v)**2))
 assert.deepEqual(m.cal.tables[0].bins[1],[1,1])
 c.asleep=true;c.age+=8
 D.update(c,sky,0,2,false)
 assert.equal(m.cal.seen,1)
 c.asleep=false;c.x=T.west;c.y=T.mid
 m.forecast=.95
 const input=L.inputs(c,sky,0)
 assert(C.plan(c,input,480,.5).x>480)
 m.forecast=0
 assert(C.plan(c,input,480,.5).x>480)
 m.danger=true
 assert(C.plan(c,input,480,.5).x<480)
 m.danger=false;m.forecast=.95;c.e=1
 assert(C.plan(c,input,480,.5).x<480)
 c.e=100
 const twin=structuredClone(c),blind=L.inputs(c,L.scene(4,0),0)
 twin.mind.plan=false
 T.move(c,blind);T.move(twin,blind)
 assert.equal(c.x,twin.x);assert.equal(c.thrust,twin.thrust)
 assert.equal(m.until,0)
 const prior=structuredClone(c)
 L.testCopy(c,8,L.empty())
 assert.deepEqual(c,prior)
}
{
 const p=make()
 for(let t=0;t<660;t++)T.step(p)
 const copy=JSON.parse(JSON.stringify(p))
 let born=false
 for(let t=0;t<960;t++){
  T.step(p);T.step(copy)
  for(const c of p.cells)if(c.age===0){
   born=true
   assert(c.mind.plan)
   assert.deepEqual(c.mind.cal,C.create())
  }
 }
 assert(born)
 assert.deepEqual(p,copy)
}
const live=require('./calibration-live.json'),study=require('./calibration-results.json')
assert.equal(study.results.length,6)
assert.equal(live.length,24)
for(const r of study.results)for(const mode of ['original','calibrated','travel','planner']){
 assert.equal(r[mode].length,7)
 assert(r[mode].every(s=>s.n===135*36&&s.visits<=s.safe&&s.loss>=0&&s.loss<=s.n))
 const row=live.find(s=>s.seed===r.seed&&s.mode===mode)
 assert(row&&(row.ticks===14400||row.alive===0))
}
console.log('Forecast weights, delayed scoring, travel decisions, blind probes, inheritance, saves and study records passed')
