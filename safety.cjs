'use strict'
const assert=require('node:assert/strict')
const T=require('./safety-trial'),B=require('./safety'),S=require('./shadows'),View=require('./shadow-trial')
const {sea}=require('./inquiry-study.cjs'),P=require('./passage'),{decide}=require('./pond')
const w=sea('renewal-0','tap'),p=w.basins[0],fish=p.cells.find(c=>!c.hunter)
const before=JSON.stringify(fish)
const choices=options=>T.compare(fish,options).pair.map(q=>q.dodge)
const both=[true,true],split=[true,false],quiet=[false,false]
assert.equal(B.light(0),0)
assert.equal(B.light(1),1)
assert(Math.abs(B.light(Math.sqrt(.03*.36))-.5)<1e-12)
assert.deepEqual(choices({passes:0}),both)
assert.deepEqual(choices({passes:1}),both)
assert.deepEqual(choices({passes:2}),split)
assert.deepEqual(choices(),split)
assert.deepEqual(choices({alarm:T.shade,safe:T.sun}),split.slice().reverse())
assert.deepEqual(choices({alarm:T.shade}),quiet)
assert.deepEqual(choices({alternate:true}),quiet)
assert.deepEqual(choices({lesion:'safe'}),both)
assert.deepEqual(choices({lesion:'alarm'}),quiet)
for(const mode of ['learn','pooled'])assert.deepEqual(choices({mode}),quiet)
const a=T.compare(fish,{mode:'renew'}),b=T.compare(fish,{mode:'renew',alarm:T.shade})
assert.deepEqual(a,b)
for(const mode of ['learn','pooled','renew','invert','paired']){
 const result=T.compare(fish,{mode})
 assert.deepEqual(result.pair[0].image,result.pair[1].image)
 assert(result.curve.every(x=>x>=0&&x<=1))
}
assert.equal(JSON.stringify(fish),before)

// The first alert is taught in full sun. Move into shade immediately
// after the issue tick. Feedback must train the stored light, not the last.
const tank=View.tank(fish,[3,3]),[c]=tank.cells
tank.shadows.mode='paired'
for(let i=-2;i<=8;i++){
 tank.sun=i<=0?1:0
 const a=View.stage(tank,0,true,i)
 S.commit(tank,c,a)
 if(i<8)assert(!c.shadow.safety)
 c.age++
}
c.age+=5;S.clearFrame(c)
const safety=c.shadow.safety
assert.equal(safety.samples,1)
assert.equal(c.shadow.last.safety.light,1)
assert.equal(c.shadow.last.y,1)
assert.equal(safety.alarmBright.filter(Boolean).length,26)
assert(Math.max(...safety.alarm)<1e-12)
assert(!safety.dark)
const danger=safety.alarmBright.slice()
tank.sun=1
for(let i=0;i<4;i++)View.present(tank,1,false)
assert.deepEqual(safety.alarmBright,danger)
assert(!T.test(tank,1).dodge)
assert(T.test(tank,1,.38,'safe').dodge)
const frozen=JSON.stringify(safety)
tank.frozen=true;View.present(tank,1,true)
assert.equal(JSON.stringify(safety),frozen)
tank.frozen=false
for(let i=0;i<30;i++)View.present(tank,0,true)
assert(T.test(tank,1).risk>.99)
for(const k of ['alarm','alarmBright','bright','dark'])assert(safety[k].every(x=>x<=1&&x>=0))
tank.memory=false
S.commit(tank,c,View.stage(tank,1,false,0))
assert(!c.shadow.safety)
const child={};S.hatch(child);assert(!child.shadow.safety)

// The observer branch learns on the same trajectories as v51.
const ref=sea('renewal-0','tap')
S.enable(w,'observe');S.enable(ref,'watch')
const copy=JSON.stringify(fish)
decide(p,fish)
assert.equal(JSON.stringify(fish),copy)
for(let i=0;i<24;i++){P.advance(w);P.advance(ref)}
const omit=(k,v)=>k==='safety'||k==='shadows'?undefined:v
assert(JSON.stringify(w,omit)===JSON.stringify(ref,omit))
const learned=p.cells.filter(c=>c.shadow.safety?.dark)
assert(learned.length>=2)
assert.notEqual(learned[0].shadow.safety.dark,learned[1].shadow.safety.dark)
const saved=learned[0].shadow.safety
S.enable(w,'renew')
assert.equal(learned[0].shadow.safety,saved)
S.enable(w,'paired')
assert(!learned[0].shadow.safety)
for(let i=0;i<24;i++)P.advance(w)
const resumed=JSON.parse(JSON.stringify(w))
for(let i=0;i<5;i++){P.advance(w);P.advance(resumed)}
assert(JSON.stringify(w)===JSON.stringify(resumed))
S.enable(w,'learn')
assert(w.basins.every(p=>p.cells.every(c=>!c.shadow.safety)))
S.enable(w,'off')
assert(w.basins.every(p=>p.cells.every(c=>!c.shadow)))
console.log('Light controls, alarm displacement, selective silencing, late feedback, saturation, private learning, replay and mode changes passed')
