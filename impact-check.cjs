'use strict'
const assert=require('node:assert/strict'),{project}=require('./impact-record.cjs')
const E=require('./expanse-check.cjs'),W=require('./wayfinding'),I=require('./impact'),P=require('./passage')
const B=require('./impact-brain'),examples=require('./impact-examples')
const w=E.start('long',true,'shoal-turn-test-0','fork','tracks')
assert.throws(()=>W.enable(w,'impact'),/visual motion/)
require('./optic').enable(w,'split')
require('./ledges').enableBank(w)
W.enable(w,'impact')
const p=w.basins[0],c=p.cells.find(c=>!c.hunter)
const a={thrust:.6,dive:0,pitch:0,turn:0,bank:0,range:32,scan:[{front:10,side:0}],meal:-1}
const old=JSON.stringify(p)
for(const q of I.options(a)){
 const result=project(p,c,a,q)
 assert.equal(result.length,5)
 assert(result.flat().every(Number.isFinite))
 assert.equal(JSON.stringify(p)===old,true,'detached movement changed live state')
}
const e=examples[0],{pick}=B.compare(e.x,e.cmd)
assert.equal(pick,2)
assert(e.paths[0][4][4]>0&&!e.paths[pick][4][4])
const avoid={index:pick,command:e.cmd[pick],left:4}
const twin=()=>{const t=structuredClone(c);t.imagine.avoid=avoid;return t}
for(const override of ['withdraw','startled','rest','evade','alarm','surfacing','grazing','journey','relay','polyp']){
 const q={...a,[override]:true},t=twin()
 I.plan(p,t,q)
 assert(!q.impact);assert.equal(q.thrust,a.thrust)
 I.commit(p,t,q)
 assert(!t.imagine.avoid)
}
const t=twin()
for(let i=0;i<4;i++){
 const q={...a},before=JSON.stringify(t)
 I.plan(p,t,q)
 assert.equal(JSON.stringify(t)===before,true)
 assert.equal(q.turn,-.95)
 I.commit(p,t,q)
}
assert(!t.imagine.avoid)
assert.equal(p.impact.completed,1)
c.imagine.avoid=avoid
W.enable(w,'fieldFixed')
assert(!p.impact&&!c.imagine.avoid)
W.enable(w,'impact')
for(let i=0;i<32;i++)P.advance(w)
E.check(w)
assert(w.basins.some(b=>b.impact.counts.some(n=>n)))
console.log('Detached physics, interrupted commands, resets and live approaches passed')
