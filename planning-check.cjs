'use strict'
process.env.COLONY_WIDTH='1440'
const assert=require('node:assert/strict')
const F=require('./frontier'),P=require('./pond'),D=require('./deliberation'),L=require('./life-history')
const J=require('./planning-trial.cjs'),Plan=require('./planning')
const p=F.start('delta','planning').basins[0],c=p.cells[0]
assert(c.deliberation.planning)
c.experience=require('./cognition').experience()
Object.assign(c.experience.motion,{steps:10,turn:.2,speed:2.7})
Object.assign(c.body,{breath:.02,distress:0})
const a=()=>({inputs:Array(12).fill(0),targets:[],meal:-1,range:40,turn:0,dive:0,thrust:.7,
 route:{kind:'meal',front:70,side:0,vertical:0,distance:70,confidence:.8},
 scan:[{front:14,side:0},{front:17,side:6},{front:12,side:9}],integration:{next:{},sky:{}}})
const before=structuredClone(c)
const x=a(),y=a()
D.plan(p,c,x);D.plan(p,c,y)
assert.deepEqual(x,y)
assert.deepEqual(c,before)
assert.equal(x.review102.last.length,4)
assert(x.review102.steps<=24*4*4)
for(const o of x.review102.last)assert(o.future.steps<=24&&o.future.steps>=1&&Number.isFinite(o.score))
const short=structuredClone(c)
D.hatch(short,'oneStroke')
const z=a();D.plan(p,short,z)
assert(z.review102.last.every(o=>o.future.steps===1))
const s=D.sense(c,x)
Plan.observe(p,c,x,s)
const long=D.review(c,a(),s,false,1)
const shortView=D.review(short,a(),{...s,trip:{...s.trip,horizon:1}},false,1)
for(const o of long.last)assert.deepEqual(o.m,shortView.last.find(u=>u.id===o.id).m)
for(const key of ['evade','withdraw','surfacing','rest','alarm','grip','rim','detour']){
 const response={...a(),[key]:true}
 D.plan(p,c,response)
 assert(!response.review102)
}
const e=c.e
L.loop.commit(p,c,x);D.commit(p,c,x)
const m=c.deliberation.planning
assert.equal(m.choices,1)
assert.equal(m.steps,x.review102.steps)
assert.equal(m.map.length,3)
assert(Math.abs(e-c.e-(x.thought.tokens*.0002+4*.00013)*x.thought.passes-Plan.fee*m.steps)<1e-9)
D.moved(c,x)
assert(m.map.every(o=>o.age===1))
const child=structuredClone(c)
L.hatch(p,child,c)
assert.deepEqual(child.deliberation.planning,Plan.hatch(false))
D.commit({...p,memory:false},c,a())
assert.deepEqual(c.deliberation.planning,Plan.hatch(false))
const flume=J.pool('inlet-1',4),body=flume.cells[0],practice=J.practice(flume,body)
for(const side of [-1,1]){
 const config={side,heading:.14,size:side*.14*18}
 const swim=(mode,course)=>J.swim(flume,body,practice,mode,{...config,course})
 assert(swim('planning','fork').clean)
 assert(!swim('swap','fork').correct)
 const tight=swim('planning','close')
 assert(tight.clean&&tight.back>0)
}
// Isolated decision. Position and depth are held fixed across body styles.
for(const style of [0,1,2]){
 const b=structuredClone(p),h=b.cells.find(c=>c.hunter),prey=b.web.shoal.fish[0]
 b.cells=[h];b.web.shoal.fish=[prey];b.food=[]
 h.arms.style=style
 Object.assign(h,{x:1000,y:340,z:20,a:0,digest:0})
 Object.assign(prey,{x:1008,y:340,z:20})
 assert.equal(P.decide(b,h).victim,prey)
 h.digest=1
 assert(!P.decide(b,h).victim)
 h.digest=0;prey.z=40
 assert(!P.decide(b,h).victim)
}
console.log('Planning caps, same proposals, safety, costs, private memory, mirrored obstacles and silver contacts passed')
