'use strict'
const assert=require('node:assert/strict')
const O=require('./optic'),P=require('./pond'),M=require('./places'),H=require('./hydro')
const T=require('./passage'),C=require('./cognition'),L=require('./optic-lane')
const {start,check}=require('./expanse-check.cjs')
const window={anchors:[{kind:2,front:64,side:0}],f:12,s:0}
const seen={kind:2,front:52,side:0}
assert.deepEqual(O.match(window,[seen]),{f:12,s:0})
assert.equal(O.match(window,[seen,{...seen,side:4}]),null)
assert.equal(O.match(window,[{...seen,kind:1}]),null)
assert.equal(O.match(window,[{...seen,side:52}]),null)
const m=O.hatch()
const fixed=[{kind:0,front:96,side:0}]
for(let i=0;i<13;i++)O.advance(m,fixed,[0,0,0],0,0,0,.5,true)
assert.equal(m.samples,1)
assert.equal(m.last.travel,0)
O.cross(m)
assert.equal(m.window,null)
assert.equal(m.samples,1)
assert.equal(m.driftF,0)
const pool=L.lane('control')
for(const factor of [.65,1.35]){
 const t=L.test(pool,0,factor)
 assert.deepEqual(t.dark,t.freeze)
 assert(L.score(t.learn).error<L.score(t.freeze).error)
 assert((L.score(t.learn).after-1)*(factor-1)<0)
}
const w=O.enable(start()),p=w.basins[0],c=p.cells.find(c=>!c.hunter)
const before=JSON.stringify(c)
P.decide(p,c)
assert.equal(JSON.stringify(c),before)
const eye=c.hydro.eye
Object.assign(eye,{samples:7,response:1,reference:2})
assert.equal(O.command(eye,.5),.725)
assert.equal(O.command(eye,.9),1)
assert.equal(O.command(eye,-.3),-.3)
for(const key of ['evade','rest','surfacing','withdraw']){
 const a={thrust:.5,[key]:true}
 O.plan(p,c,a)
 assert.equal(a.thrust,.5)
}
// No dependence on a hidden ground velocity or hidden displacement.
function replay(speed,shift){
 const o=structuredClone(c)
 o.body.vx=speed;o.body.vy=-speed
 const a={view:[seen],turn:.1,thrust:.5,pressure:o.body.pressure,startDepth:o.z,heading:o.a}
 M.remember(o.places,0,'meal',a.pressure,[],.5)
 O.stroke(p,o,a,false)
 M.update(p,o,a,a.heading)
 C.learn(p,o,a,o.x+shift,o.y+shift,o.a,960,720)
 return [o.places,o.experience.motion,a.motionCue]
}
assert.deepEqual(replay(0,0),replay(20,70))
const offspring=structuredClone(c)
H.hatch(offspring,c,p)
assert.deepEqual(offspring.hydro.eye,O.hatch())
for(let t=0;t<80;t++)T.advance(w)
assert(check(w).some(c=>c.hydro.eye.samples>=4))
const copy=JSON.parse(JSON.stringify(w))
for(let i=0;i<4;i++){T.advance(w);T.advance(copy)}
assert(JSON.stringify(w)===JSON.stringify(copy))
console.log('Ambiguity, aftereffect, safety, sensory isolation, inheritance and replay passed')
