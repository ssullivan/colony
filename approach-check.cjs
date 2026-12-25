'use strict'
const assert=require('node:assert/strict')
const L=require('./ledges'),C=require('./column'),N=require('./nests'),A=require('./approach'),W=require('./aim-weights'),T=require('./approach-trial')
const eq=(a,b)=>assert(Math.abs(a-b)<1e-9,a+' differs from '+b)
const fish={id:8,e:10,g:[.5,.5,.5],body:{change:0}}
L.hatch(fish)
assert.equal(fish.bank,undefined)
const sea={basins:[{cells:[fish],ledges:{}}]}
L.enableBank(sea)
const old=structuredClone(fish)
L.enableBank(sea)
assert.deepEqual(fish,old)
const child={id:12}
L.hatch(child,fish)
assert.notDeepEqual(child.bank.genes,fish.bank.genes)
assert(child.bank.genes.every((x,i)=>Math.abs(x-fish.bank.genes[i])<=.16))
assert.equal(child.roll,0)
const a={turn:1,dive:0,thrust:1}
L.motor(fish,a)
eq(a.bank,Math.tanh(fish.bank.genes[0]))
for(const sign of [1,-1]){
 for(let t=0;t<60;t++){
  L.rotate(fish,{...a,bank:sign,pitch:sign},1)
  assert(Math.abs(fish.roll)<=1.4)
 }
 assert(sign*fish.roll>1.29&&sign*fish.pitch>.77)
}
assert(fish.e<10)
for(let t=0;t<100;t++)L.rotate(fish,{turn:0,thrust:0},0)
eq(fish.roll,0)
function stroke(roll){
 const c={diving:[0,.5,.5,.5,.5,.5],vz:0,z:60,e:20,air:1}
 if(roll!=null)Object.assign(c,{roll,bank:{}})
 const a={dive:1,thrust:0}
 C.swim({},c,a)
 return {z:c.vz/.34,y:a.sideForce||0,e:c.e}
}
const flat=stroke(null)
assert.deepEqual(stroke(0),flat)
for(const sign of [1,-1]){
 const f=stroke(sign*Math.PI/4)
 eq(f.z,flat.z/Math.SQRT2);eq(f.y,-sign*f.z)
 eq(Math.hypot(f.z,f.y),flat.z);eq(f.e,flat.e)
}
assert.equal(W.motor.length,A.count)
const course={angle:0,d:28,heading:.2,reach:14,agility:.26,speed:3,radius:34,stone:false}
assert(!T.run(null,course).delivered)
assert(T.run(W.motor,course).delivered)
assert(!T.run(W.motor,{...course,stone:true}).delivered)
// Looking twice at the same scene must not train the fish or draw a new action.
const c={x:158,y:210,z:62,a:0,g:[.5],pitch:0,yawRate:0,age:220,e:100,id:5,body:{breath:0,hunger:.1,vx:0,vy:0},vz:0}
const p={cells:[c],t:0,forest:{beds:[{x:220,y:210,top:44}]},state:0}
N.enable({basins:[p]},'angle',true)
p.nests.objects=[{...p.nests.objects[0],x:184,y:210}]
const plan=p=>{
 const a={range:95,meal:-1}
 N.plan(p,p.cells[0],a)
 return a
}
let action
for(;p.t<100;p.t++)if((action=plan(p)).builder?.path)break
assert(action.builder.path)
const snapshot=structuredClone(p)
assert.deepEqual(plan(p),action);assert.deepEqual(snapshot,p)
assert.deepEqual(Object.keys(action.builder.path).sort(),['cue','push'])
N.commit(p,c,action)
assert.equal(p.nests.approach.plans,1)
assert.notEqual(c.nest.touch.w[1],W.push)
assert.deepEqual(plan(p),plan(JSON.parse(JSON.stringify(p))))
assert.equal(plan(p).builder.nextBits,undefined)
N.leave(p,c)
assert(!c.nest.builder.path)
console.log('Roll inheritance, damping, fin force, learned push, private intentions and replay passed')
