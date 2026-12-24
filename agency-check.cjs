'use strict'
const assert=require('node:assert/strict')
const Q=require('./agency'),K=require('./shell-school'),N=require('./nests'),P=require('./passage')
const {setup}=require('./longevity-study.cjs'),F=require('./food-web'),{audit}=require('./nest-study.cjs')
const eye=K.train(56321),prior=Q.pack(eye)
assert.deepEqual(Object.keys(prior),['format','weights'])
assert.throws(()=>Q.unpack({...prior,format:'wrong'}))
for(const w of [[0],['0',0,0,0,0],[Infinity,0,0,0,0],[0,0,5,0,0]])assert.throws(()=>Q.mind(2,{...prior,weights:w}))
const a=Q.mind(1,prior),b=Q.mind(2,JSON.parse(JSON.stringify(prior)))
assert.notEqual(a.eye.w,b.eye.w);assert.deepEqual(a.eye.w,b.eye.w)
assert.equal(a.eye.lessons,0);assert.equal(a.last,null)
assert.equal(Q.estimate(a.eye,K.scene(88,0)),0)
for(let i=1;i<=16;i++)assert.equal(Math.round(Q.estimate(a.eye,K.scene(i+881,i))),i)
const sample=K.scene(1,1)
Q.touch(a.eye,sample)
assert.notDeepEqual(a.eye.w,b.eye.w)
assert.deepEqual(b.eye.w,prior.weights)
assert.equal(b.eye.lessons,0)
assert.deepEqual(Q.features(Q.retina()),[0,0,0,0,0])
// Identical successes after presses. Only the wait trials change.
const seed=0x49621a3
const [spring,automatic,fragile]=Q.types.map(t=>K.interventions(seed,t,32))
assert.deepEqual(spring.q.press,automatic.q.press)
assert.deepEqual(automatic.q.wait,fragile.q.wait)
assert(Q.prefer(spring.q)&&!Q.prefer(automatic.q)&&!Q.prefer(fragile.q))
assert(Q.effect(fragile.q)<0)
const original=Q.effect(spring.q)
Q.outcome(spring.q,{trial:false,press:true,amount:5},true)
assert.equal(Q.effect(spring.q),original)
assert(!Q.decide(spring.q,false,3).press&&Q.decide(spring.q,false,6).press)
for(const type of Q.types){
 const test=K.interventions(124,type,8)
 assert.deepEqual(test.events,K.interventions(124,type,16).events.slice(0,16))
}
const mixed=K.train(56321,32,true)
assert.equal(mixed.lessons,32)
for(let n=1;n<=16;n++){
 for(const kind of ['pebble','star','fish','mix','minnow'])
  assert.equal(Math.round(Q.estimate(mixed,K.scene(seed+n,n,kind))),n)
 assert(Math.round(Q.estimate(mixed,K.scene(seed+n,n,'ring')))<n)
}
for(let i=1;i<=32;i++){
 const key=Math.imul(i,seed)>>>0
 const steady=K.switching(key,false),changed=K.switching(key,true)
 const split=steady.split
 assert.equal(split,changed.split)
 assert.deepEqual(steady.rows.slice(0,split),changed.rows.slice(0,split))
 for(const k of ['recent','lifetime','adaptive'])
  assert.equal(steady.rows[split][k],changed.rows[split][k])
}
const q=Q.mind(17,null,true)
for(let i=0;i<30;i++){
 Q.outcome(q,{trial:true,press:true},true)
 Q.outcome(q,{trial:true,press:false},false)
}
assert(Q.prefer(q))
for(let i=0;i<10;i++){
 Q.outcome(q,{trial:true,press:true},false)
 Q.outcome(q,{trial:true,press:false},true)
}
assert(!Q.prefer(q))
assert(Q.rate(q.press)-Q.rate(q.wait)>.1)
const frozen=structuredClone(q.model)
Q.outcome(q,{trial:false,press:true},true)
assert.deepEqual(q.model,frozen)
const w=N.enable(F.enable(setup('weave','long'),{shoal:'elapsed'}),'agency',true,prior,{adaptive:true,changing:true})
let copies=[]
for(let t=0;t<120&&copies.length<2;t++){
 P.advance(w)
 for(const p of w.basins){
  audit(p)
  assert(Math.abs(F.audit(p).error)<1e-5)
 }
 copies=w.basins.flatMap(p=>p.cells.map(c=>c.nest.cause).filter(q=>q?.last))
}
assert(copies.length>=2)
assert(copies[0].model&&copies[0].model!==copies[1].model)
assert.notEqual(copies[0].eye.w,copies[1].eye.w)
assert.deepEqual(Q.pack(eye),prior)
const r=JSON.parse(JSON.stringify(w))
for(let t=0;t<20;t++){P.advance(w);P.advance(r)}
assert(JSON.stringify(w)===JSON.stringify(r))
console.log('Private weights, zero to sixteen, matched interventions, trial isolation, real grips, energy and saved worlds passed')
