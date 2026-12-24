'use strict'
const assert=require('node:assert/strict')
const O=require('./oracle-sea.cjs'),{create}=require('./foresight-study.cjs')
const T=require('./passage'),R=require('./regions'),C=require('./column'),K=require('./relearning')
const w=create('assay-test','replay'),[p]=w.basins
const c=O.founders(w)[0]
assert.equal(O.founders(w).length,8)
assert.equal(new Set(O.founders(w)).size,8)
assert.equal(O.founders(w).filter(c=>p.cells.includes(c)).length,4)
assert(O.founders(w).every(c=>!c.hunter))
const a=()=>({range:48,targets:[],meal:-1})
const track=()=>({seen:new WeakMap(),order:new WeakMap(),draw:()=>.5,shuffled:0,directed:0,remote:0,redirects:0})
const near={x:48,y:70,z:12,kind:1,payload:-10}
const far={x:150,y:70,z:12,kind:2,payload:40}
const test={...p,food:[near,far]}
Object.assign(c,{x:40,y:70,z:12})
const before=JSON.stringify(test)
for(const mode of ['both','location','value','local','falseMap','falseLocal','arrival']){
 const act=a(),r=track(),best=O.feed(test,c,act,mode,(_,f)=>f.payload,r)
 if(mode==='location'||mode==='local')assert.equal(best.f,near)
 if(mode==='value'||mode==='falseLocal')assert.equal(best,undefined)
 if(mode==='both'||mode==='arrival'){
  assert.equal(best.f,far)
  assert.equal(act.meal,-1)
  assert.equal(r.remote,1)
 }
 if(mode==='falseMap'){
  assert.equal(best.f,near)
  assert.equal(r.shuffled,2)
  assert.equal(act.meal,0)
 }
}
assert.equal(JSON.stringify(test),before)
const d=a()
O.steer(c,d,{x:-920,y:10,z:130})
assert(Math.abs(d.turn)<=1&&Math.abs(d.dive)<=1&&d.thrust<=1&&d.thrust>=0)
const clock=O.weather(w),forecast=O.projection(clock)
// Independently advance the original two tide clocks, change chemistry
// and drift through a reversal, checking both free and anchored particles.
for(const basin of w.basins){
 basin.food=[{x:539,y:476,z:60,kind:0,payload:12,expires:900},
  {x:315,y:357,z:11,kind:2,payload:-8,expires:900},
  {x:808,y:291,z:164,site:3,kind:1,payload:24,expires:900}]
}
const truth=w.basins.map(b=>b.food.map(f=>[1,32,249,251,327,450].map(h=>forecast(b,f,h))))
for(let t=1;t<=450;t++){
 for(const [i,b] of w.basins.entries()){
  b.t=t;R.tick(b)
  for(const [j,f] of b.food.entries()){
   C.drift(b,f);K.condition(b,f)
   const k=[1,32,249,251,327,450].indexOf(t)
   if(k>=0)assert.equal(truth[i][j][k],f.payload)
  }
 }
 T.tide(w)
}
console.log('Observation masks, shuffling, physical contact, steering, tides and chemistry passed')
