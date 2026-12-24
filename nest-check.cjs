'use strict'
const assert=require('node:assert/strict')
const N=require('./nests'),Pond=require('./pond'),P=require('./passage'),F=require('./food-web')
const {setup}=require('./longevity-study.cjs'),{audit}=require('./nest-study.cjs')
const w=N.enable(F.enable(setup('weave','long'),{shoal:'elapsed'}))
const initial=JSON.stringify(w)
const clone=()=>JSON.parse(initial).basins[0]
function park(c,x=100,y=130,z=61){Object.assign(c,{x,y,z,a:0,pitch:0})}
function grasp(p,c,j=0){
 Object.assign(p.nests.objects[j],N.lip(p,c))
 assert(N.load(p,c,j))
}
{
 const p=clone(),[a,b]=p.cells.filter(c=>!c.hunter),s=p.nests
 park(a);park(b)
 assert(!N.load(p,a,0))
 grasp(p,a)
 assert(!N.load(p,b,0))
 Object.assign(s.objects[1],N.lip(p,a))
 assert(!N.load(p,a,1))
 const act={meal:1,range:90}
 N.plan(p,a,act,{dist:25})
 assert.equal(act.meal,-1)
 assert(act.grip.spill)
 N.commit(p,a,act)
 assert.equal(a.nest.load,null)
 assert.equal(s.spills,1)
 const z=s.objects[0].z
 N.tick(p)
 assert(s.objects[0].z>z)
 grasp(p,b)
 const prior=b.e,u={}
 N.commit(p,b,u)
 assert(u.stride<1&&b.e<prior)
 b.a=Math.PI/2;b.pitch=.55
 N.follow(p,b)
 const tip=N.lip(p,b)
 for(const key of ['x','y','z'])assert.equal(s.objects[0][key],tip[key])
 audit(p)
 // A patch of rock cannot be reached through the wall of an arch.
 const wall=p.ledges.walls[0]
 N.leave(p,b)
 park(b,wall.x-19,wall.y,30)
 Object.assign(s.objects[2],{x:wall.x+2,y:wall.y,z:30})
 assert(!N.load(p,b,2))
}
{
 const p=clone(),s=p.nests,b=s.sites[0],c=p.cells.find(c=>!c.hunter)
 b.need=3
 for(let i=0;i<3;i++){
  park(c);grasp(p,c,i);park(c,b.x-12,b.y,b.z)
  N.follow(p,c);N.release(p,c)
  assert.equal(s.finished,+(i===2))
 }
 assert.equal(c.nest.trace,0)
 assert.equal(c.nest.success,1)
 assert(N.cover(p,c))
 assert(!N.load(p,c,0))
 assert.equal(s.placed,3)
 const copy=JSON.parse(JSON.stringify(p))
 for(let t=1;t<=N.life+24;t++)for(const q of [p,copy]){q.t=t;N.tick(q)}
 assert(!N.cover(p,c))
 assert(s.objects.slice(0,3).every(o=>o.bed==null&&o.settled))
 assert.deepEqual(copy.nests,s)
 audit(p)
}
{
 const p=clone(),c=p.cells.find(c=>!c.hunter)
 park(c);grasp(p,c)
 c.e=.00001
 Pond.step(p)
 assert(!p.cells.includes(c))
 assert.equal(p.nests.objects[0].held,null)
 audit(p)
}
{
 const u=JSON.parse(initial),[p,dst]=u.basins,c=p.cells.find(c=>!c.hunter)
 c.age=250
 park(c,p.basin.x,p.basin.y,p.basin.z)
 grasp(p,c);c.nest.trace=.8
 for(const b of u.basins)b.t=125
 P.exchange(u)
 assert(dst.cells.includes(c))
 assert.equal(c.nest.trace,0)
 assert.equal(c.nest.load,null)
 assert.equal(p.nests.objects[0].held,null)
 audit(p);audit(dst)
}
{
 const p=clone(),c=p.cells.find(c=>!c.hunter),h=p.cells.find(c=>c.hunter)
 p.cells=[h,c];p.food=[];p.supply=0
 park(c);park(h);c.age=h.age=250
 grasp(p,c)
 const b=p.nests.sites[0]
 Object.assign(b,{x:c.x,y:c.y,z:c.z,until:20})
 assert.equal(Pond.decide(p,h).victim,null)
 b.until=0
 assert.equal(Pond.decide(p,h).victim,c)
 c.arms.spines=0
 Pond.step(p)
 assert.equal(p.nests.objects[0].held,null)
 audit(p)
}
let held=false
for(let t=0;t<100;t++){
 P.advance(w)
 for(const p of w.basins){
  audit(p)
  assert(Math.abs(F.audit(p).error)<1e-5)
 }
 if(w.basins.some(p=>p.cells.some(c=>c.nest.load!=null))){held=true;break}
}
assert(held)
const replay=JSON.parse(JSON.stringify(w))
for(let t=0;t<30;t++){P.advance(w);P.advance(replay)}
assert(JSON.stringify(w)===JSON.stringify(replay))
console.log('Shell contact, ownership, escape, drag, release, shelter, storms, death, crossings, energy and loaded saves passed')
