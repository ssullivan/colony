'use strict'
const assert=require('node:assert/strict'),N=require('./nests'),U=require('./nudge'),T=require('./nudge-trial')
const W=require('./credit-weights'),Q=require('./credit'),L=require('./brace-lab')
const eq=(a,b)=>assert(Math.abs(a-b)<1e-8,a+' differs from '+b)
// Check the temporal target with and without a same-site return.
const q=Q.hatch(W)
assert(!Q.decide(q,1,2,false,W))
Q.observe(q,false)
const base=Q.scores(q,1)[0],later=Q.scores(q,2)
for(const [same,dt,expected] of [[false,40,0],[true,40,.99**40],[true,80,.99**80]]){
 const copy=structuredClone(q)
 Q.decide(copy,2,2+dt,same,W)
 eq(Q.scores(copy,1)[0],base+.5*(expected*Math.max(...later)-base))
 assert.equal(copy.updates,1)
}
const immediate=Q.hatch(W)
assert(Q.decide(immediate,4,10,false,W))
Q.observe(immediate,true)
eq(immediate.last.reward,.68)
assert.equal(immediate.pending,null)
assert.deepEqual(q.w,W)
const baseline=L.exam(W).first
assert.equal(baseline,3)
for(const need of [2,3,4]){
 const frozen=L.practice(1,need,8,'fixed')
 assert.deepEqual(frozen.m.w,W)
 assert.equal(frozen.m.updates,0)
 assert.equal(L.exam(L.practice(1,need,8,'guided').m.w).first,need)
}
assert.deepEqual(L.practice(5,2,4,'reward'),L.practice(5,3,4,'reward'))
// Equal and opposite impulses conserve horizontal momentum. Drag acts
// separately, while the collision itself dissipates kinetic energy.
for(const stone of [false,true]){
 const a={x:0,y:0,slide:{x:2,y:1},stone},b={x:5,y:0,stone:!stone,settled:true}
 const energy=()=>[a,b].reduce((s,p)=>s+U.mass(p)*((p.slide?.x||0)**2+(p.slide?.y||0)**2),0)
 const initial=energy()
 assert(U.impact(a,b))
 eq(a.slide.x*U.mass(a)+b.slide.x*U.mass(b),2*U.mass(a))
 eq(a.slide.y*U.mass(a)+b.slide.y*U.mass(b),U.mass(a))
 assert(energy()<initial)
 assert(!U.impact(a,b))
}
const shell=T.run(false,0,1,false),pebble=T.run(true,0,1,false),collision=T.run(true,0,1,true)
assert.equal(shell.arrived,1);assert.equal(pebble.arrived,0)
assert(shell.frames[1][0].x>pebble.frames[1][0].x)
assert(collision.frames.at(-1)[1].inside&&collision.impacts===1)
assert.equal(T.run(false,100,1,false).falls,1)
for(const f of T.run(false,0,1,true,false).frames)assert(f[0].x===-36&&f[1].x===-23)
function make(id=5){
 const c={x:169,y:210,z:62,a:0,g:[.5],pitch:0,age:220,e:100,id,body:{breath:0,hunger:.1},vz:0}
 const p={cells:[c],t:0,forest:{beds:[{x:220,y:210,top:44}]},state:0}
 N.enable({basins:[p]},'nudge',true)
 const s=p.nests
 s.objects=[{...s.objects[0],x:184,y:210}]
 return p
}
function stroke(p,contact=false){
 const c=p.cells[0]
 N.commit(p,c,{range:95,grip:contact?{lift:0}:null,thrust:1})
 N.follow(p,c)
 p.t++;N.tick(p)
}
const p=make(),c=p.cells[0],o=p.nests.objects[0]
stroke(p,true)
assert(c.nest.touch.watch&&!('id' in c.nest.touch.watch))
assert(!N.load(p,c,0)&&o.slide&&o.held==null)
eq(c.e,100-U.cost)
const replay=JSON.parse(JSON.stringify(p))
for(let j=0;j<15;j++){stroke(p);stroke(replay)}
assert.deepEqual(p,replay)
assert.equal(o.bed,0)
assert.equal(p.nests.motion.observed,1)
assert(c.nest.touch.last.delivered)
assert.equal(c.nest.touch.lessons,1)
const hidden=make()
stroke(hidden,true)
hidden.cells[0].x-=85
stroke(hidden)
assert.equal(hidden.cells[0].nest.touch.lessons,0)
assert.equal(hidden.nests.motion.missed,1)
const carry=make(4)
stroke(carry,true)
const carrier=carry.cells[0]
assert.equal(carrier.nest.load,0)
carrier.x=205
N.commit(carry,carrier,{range:95,grip:{drop:true}})
assert(carrier.nest.touch.last.delivered&&!carrier.nest.touch.last.push)
eq(carrier.nest.touch.last.spent,.014)
assert.equal(carry.nests.motion.pushes,0)
const denied=make()
denied.cells[0].x-=25;stroke(denied,true)
assert.equal(denied.nests.motion.pushes+denied.nests.lifts,0)
const twins=[U.hatch(2),U.hatch(2)]
const cue=U.cue(0,false,36)
U.learn(twins[0],cue,true,true,U.cost)
U.learn(twins[1],cue,true,false,U.cost)
const choices=twins.map(x=>Array.from({length:128},()=>+U.choose(x,cue)).reduce((s,v)=>s+v,0))
assert(choices[0]>choices[1])
console.log('Matched nudges after success and failure',choices)
console.log('Delay, returns, guided and frozen learners, collisions, replay, hidden losses and contact passed')
