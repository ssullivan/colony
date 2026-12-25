'use strict'
const assert=require('node:assert/strict')
const M=require('./reef-map'),F=require('./fork-trial'),G=require('./grazing-trial'),T=require('./wayfinding-trial')
const W=require('./wayfinding'),I=require('./imagination'),P=require('./passage'),H=require('./habitat')
const pool=G.pool('compass'),c=pool.cells[0],practice=T.practice(pool,c),saved=JSON.stringify(pool)
const trial=(mode,side=-1,opt={})=>F.swim(pool,c,mode,{practice,side,record:true,plane:301,heading:-.12,...opt})
const own=trial('solid'),swap=trial('solidSwap'),other=trial('solid',1)
const expired=trial('solid',-1,{delay:53}),erased=trial('solidForget')
assert(own.arrived&&own.correct&&own.bumps===0&&other.arrived&&other.correct)
assert(!swap.correct&&!swap.arrived)
assert.deepEqual(own.survey,swap.survey)
assert.deepEqual(swap.frames[0].q.view,other.frames[0].q.view)
assert.deepEqual(own.frames[0].q.view.filter(o=>!o.age),swap.frames[0].q.view.filter(o=>!o.age))
assert.deepEqual(expired.frames,erased.frames)
assert.equal(JSON.stringify(pool),saved)
assert.deepEqual(own,trial('solid'))
// Before entering the channel the opposite-survey swimmer follows the
// other layout's twin, whose actual dead end is on the opposite side.
for(let i=0;i<Math.min(swap.entered,other.entered);i++){
 const a=swap.frames[i],b=other.frames[i]
 assert.deepEqual(a,b)
 for(const o of a.q?.view??[]){
  assert.deepEqual(Object.keys(o).sort(),['age','front','pressure','side'])
  assert(o.age<=52)
 }
}
for(const heading of [-.24,.24])for(const size of [-5,5])for(const shift of [-1,6]){
 const x=trial('solidForget',-1,{heading,size,shift})
 const y=trial('solidForget',1,{heading,size,shift})
 assert.deepEqual(x.frames.slice(0,x.entered),y.frames.slice(0,y.entered))
 assert.equal(x.entry,y.entry)
}
assert.deepEqual(M.paths({front:0,side:0},[]),[[0,0]])
const view=[{front:36,side:0}]
const m=M.merge([],view,80,.52)
const aged=M.advance(m,0,0,0)
assert.deepEqual(M.merge(aged,[],28,.52),aged)
assert.equal(M.merge(aged,[{front:18,side:0}],60,.52).length,2)
assert.deepEqual(M.merge(aged,[],60,.52),[])
assert.deepEqual(M.merge(aged,[],28,.59),[])
const moved=M.advance(m,Math.PI/2,2,-3)[0]
assert(Math.abs(moved.front+2)<.13&&Math.abs(moved.side+33)<.01)
assert.deepEqual(m,[{front:36,side:0,age:0,pressure:.52}])
assert.equal(M.merge(Array(60).fill(aged[0]),view,16,.52).length,1)
assert.equal(M.merge(Array(60).fill(aged[0]),[],16,.52).length,48)
// Drive the actual live model from a visible survey and compare a save
// with a new animal, without using the detached intervention.
const E=require('./expanse-check.cjs'),w=E.start('long',true,'spur-0','fork','tracks')
W.enable(w,'solid')
assert.deepEqual(w.basins.map(b=>b.ledges.relief.forks??0),[1,0,0,2,0])
const p=w.basins[0],animal=p.cells.find(x=>!x.hunter)
Object.assign(animal,{a:0,x:352,y:435,z:76,experience:{motion:{...practice,u:0,v:0}}})
animal.body.pressure=.59
const look=range=>({route:{kind:'meal',front:140,side:0,vertical:0},meal:-1,thrust:.7,turn:0,dive:0,
 range,inputs:[0,0,0],integration:{sky:{hazard:false},next:{}},breath:0})
const before=JSON.stringify(animal)
const a=look(80)
I.plan(p,animal,a)
assert(a.surface?.length)
assert.equal(JSON.stringify(animal),before)
I.finish(p,animal,a)
assert(animal.imagine.reefMap.length)
const twin=JSON.parse(JSON.stringify(animal))
const q=look(28),copy=look(28)
I.plan(p,animal,q);I.plan(p,twin,copy)
assert.deepEqual(q.journey,copy.journey)
assert(q.journey.recalled)
const danger=look(28)
danger.evade=true
I.plan(p,animal,danger)
assert(!danger.journey)
I.finish(p,animal,danger)
assert.equal(animal.imagine.reefMap[0].age,2)
p.memory=false;I.finish(p,twin,look(28));p.memory=true
assert(!twin.imagine.reefMap)
I.hatch(p,twin,animal);assert(!twin.imagine.reefMap)
for(const b of w.basins)b.t=125
P.tide(w)
Object.assign(animal,{x:p.basin.x,y:p.basin.y,z:p.basin.z,age:250})
P.exchange(w)
assert(w.basins[1].cells.includes(animal))
assert(!animal.imagine.reefMap)
for(const width of [-5,0,5]){
 const sys={walls:[],relief:{forms:F.layout(-1,width)}}
 assert(H.ledges.blocked(sys,{x:310,y:322,z:76},50,0,0))
 assert(!H.ledges.blocked(sys,{x:310,y:378,z:76},50,0,0))
}
console.log('Survey swaps, blind approaches, expiry, new evidence, integration, replay, live memory and migration passed')
