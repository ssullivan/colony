'use strict'
const assert=require('node:assert/strict')
const N=require('./nests'),U=require('./nudge'),T=require('./tempo'),L=require('./tempo-lab')
const eq=(a,b)=>assert(Math.abs(a-b)<1e-9,a+' differs from '+b)
const fast=L.practice(12),slow=L.practice(48),cut=L.practice(12,2)
const p=(...args)=>L.test(...args).probability
assert.deepEqual(fast.touch,slow.touch)
assert.deepEqual(fast.touch,cut.touch)
assert(p(fast)>.75&&p(slow)<.25)
eq(p(fast,true),p(slow,true))
eq(p(fast,false,slow),p(slow));eq(p(slow,false,fast),p(fast))
assert(p(cut,true)<p(fast,true))
assert.equal(fast.m.lessons,12)
const {x}=L
const riskFirst=T.estimate(cut.m,x,cut.touch,'untimed')
const timeFirst=T.estimate(cut.m,x,cut.touch,'timeonly')
eq(p(cut,true),riskFirst.probability)
eq(timeFirst.untimed,riskFirst.probability)
eq(riskFirst.timeonly,timeFirst.probability)
const trial=T.hatch()
T.learn(trial,x,true,20,true)
eq(T.predict(trial,x,1).ticks,20*.42)
eq(T.predict(trial,x,1).risk,.42)
assert.deepEqual(T.predict(trial,x,0),{ticks:0,risk:0})
for(let j=0;j<100;j++){
 const a=U.hatch(j),b=U.hatch(j)
 const q=T.decide(T.hatch(),x,a,'tempo')
 assert.equal(q.push,U.choose(b,x))
 assert.equal(q.changed,false);assert.equal(a.bits,b.bits)
}
function scene(id=5){
 const c={id,x:158,y:210,z:62,a:0,g:[.5],pitch:0,yawRate:0,age:220,e:100,body:{breath:0,hunger:.1,vx:0,vy:0},vz:0}
 const p={cells:[c],t:0,forest:{beds:[{x:220,y:210,top:44}]},state:0}
 N.enable({basins:[p]},'tempo',true)
 p.nests.objects=[{...p.nests.objects[0],x:184,y:210}]
 return p
}
function plan(p,danger){
 const a={meal:-1,range:95}
 N.plan(p,p.cells[0],a,danger)
 return a
}
function advance(p,a){
 const c=p.cells[0]
 N.commit(p,c,a);N.follow(p,c)
 p.t++;N.tick(p)
}
const sea=scene(),c=sea.cells[0],s=sea.nests
for(;sea.t<100&&!plan(sea).builder?.decision;sea.t++){}
assert(plan(sea).builder?.decision)
const before=structuredClone(sea),start=plan(sea)
assert.deepEqual(start,plan(sea));assert.deepEqual(before,sea)
assert.deepEqual(Object.keys(start.builder.decision).sort(),['byRisk','byTime','changed','probability','push','x'])
assert(start.builder.decision.x.every(Number.isFinite))
advance(sea,start)
assert.equal(c.nest.tempo.active.ticks,1)
const replay=JSON.parse(JSON.stringify(sea))
for(const v of [sea,replay]){
 const a=plan(v)
 assert(a.builder.path&&!a.builder.decision)
 advance(v,a)
 advance(v,plan(v,{dist:10}))
}
assert.equal(JSON.stringify(sea),JSON.stringify(replay))
const m=c.nest.tempo
assert.equal(m.lessons,1)
assert.equal(m.last.outcome,'interrupted')
assert.equal(m.last.ticks,2)
assert.equal(c.nest.touch.lessons,0)
assert.equal(s.tempo.push.broken+s.tempo.carry.broken,1)
assert.equal(s.approach.plans,1)
advance(sea,plan(sea))
assert(c.nest.tempo.active)
N.leave(sea,c)
assert.equal(s.tempo.censored,1);assert.equal(m.active,null);assert.equal(m.lessons,1)
assert(!N.mind().tempo)
// Force each action only after choosing on the first frame. From here on
// use the normal contact, movement, tracking and release code.
function approach(push){
 const v=scene(),b=v.cells[0]
 b.x=169
 const a=plan(v)
 assert(a.builder?.decision)
 a.builder.decision.push=a.builder.path.push=push
 a.grip={lift:0};a.thrust=1
 advance(v,a)
 assert(b.nest.tempo.active.contact)
 return v
}
const drop=approach(false),d=drop.cells[0]
d.x=205
advance(drop,{range:95,grip:{drop:true}})
assert.equal(d.nest.tempo.last.outcome,'delivered')
assert.equal(d.nest.tempo.last.ticks,2)
assert.equal(d.nest.tempo.lessons,1)
assert.equal(d.nest.touch.lessons,1)
const visible=approach(true),lost=structuredClone(visible)
lost.cells[0].x-=85
advance(lost,{range:95})
const l=lost.cells[0].nest
assert.equal(l.tempo.last.outcome,'unseen')
assert.equal(l.tempo.lessons,1);assert.equal(l.touch.lessons,0)
assert.equal(lost.nests.tempo.push.unseen,1)
assert.equal(lost.nests.tempo.push.broken,0)
for(let j=0;j<15;j++)advance(visible,{range:95})
const v=visible.cells[0].nest
assert.equal(v.tempo.last.outcome,'delivered')
assert(v.tempo.last.ticks>2)
assert.equal(v.touch.lessons,1);assert.equal(v.tempo.lessons,1)
console.log('Timing transfer, selective erasure, interruptions, private choice, replay, carry, observed and unseen pushes passed')
