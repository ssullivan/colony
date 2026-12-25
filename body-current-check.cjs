'use strict'
const assert=require('node:assert/strict')
const O=require('./optic'),H=require('./hydro'),T=require('./passage')
const {start,check}=require('./expanse-check.cjs')
const w=O.enable(start(),'split')
const p=w.basins[0],c=p.cells.find(c=>!c.hunter),m=c.hydro.eye
assert(check(w).every(f=>f.hydro.eye.body.effort===0))
assert.equal(O.predict(m,.6),null)
Object.assign(m,{samples:5,response:2,reference:2,driftF:.25,driftS:-.2})
assert.equal(O.predict(m,.5),1.25)
assert.equal(O.command(m,.5),.375)
for(const thrust of [0,-.4])assert.equal(O.command(m,thrust),thrust)
for(const guard of [{rest:true},{surfacing:true},{evade:true},{withdraw:true},{hurt:{severity:.6}},
 {integration:{next:{asleep:true}}},{integration:{next:{},sky:{hazard:true}}}]){
 const a={thrust:.5,...guard}
 O.plan(p,c,a)
 assert.equal(a.thrust,.5)
}
const child=structuredClone(c)
H.hatch(child,c,p)
assert.deepEqual(child.hydro.eye,O.hatch('split'))
O.advance(m,[{kind:1,front:70,side:0}],[.2,0,0],0,0,0,.5,true)
assert(m.window&&m.body.effort>0)
Object.assign(c,{x:p.basin.x,y:p.basin.y,z:p.basin.z,age:230})
for(const b of w.basins)b.t=125
const copy=JSON.parse(JSON.stringify(w))
for(const sea of [w,copy]){
 T.exchange(sea)
 const eye=sea.basins[1].cells.find(f=>f.id===c.id).hydro.eye
 assert.equal(eye.window,null)
 assert.equal(eye.driftF,0)
 assert.equal(eye.driftS,0)
 assert.equal(eye.body.effort,.14)
 assert.equal(eye.samples,5)
 assert.equal(O.predict(eye,.5),1)
 for(let i=0;i<4;i++)T.advance(sea)
}
assert(JSON.stringify(w)===JSON.stringify(copy))
// Different views with identical skin signals can change the drift estimate without changing propulsion.
function watch(distance){
 const eye=O.hatch('split')
 for(let i=0;i<=O.span;i++)O.advance(eye,[{kind:1,front:80-i*distance,side:0}],[.3,0,0],0,0,0,.5,true)
 assert.equal(eye.samples,1)
 return eye
}
const fast=watch(1.5),slow=watch(.5)
assert.equal(fast.response,slow.response)
assert(fast.driftF>0&&slow.driftF<0)
console.log('Split motor learning, safety, inheritance, tidal crossing and replay passed')
