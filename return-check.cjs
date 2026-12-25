'use strict'
const assert=require('node:assert/strict')
const T=require('./passage'),D=require('./digestion'),M=require('./places')
const {setup}=require('./longevity-study.cjs')
const w=setup('back-to-school','long')
const [p,q]=w.basins,c=p.cells.find(c=>!c.hunter)
for(const b of w.basins)b.navigation.outcomes=true
const m=c.places
function bite(value){
 const a={shear:{},view:[],pressure:c.body.pressure,breath:0,ache:0}
 D.swallow(p,c,a,1,value)
 M.update(p,c,a,c.a)
 return m.records[0]
}
let r=bite(24)
assert.equal(r.credit,0)
assert.equal(r.outcome,0)
assert.equal(c.palate.traces[0].place,r.link)
const copy=structuredClone(c)
copy.gut.packets[0].value=-24
// Same perceptions through the last pre-digestion tick.
for(let i=0;i<34;i++){
 p.t++;D.tick(p,c);D.tick(p,copy)
 assert.deepEqual(c.places,copy.places)
 assert.equal(r.outcome,0)
}
// Lose sight of this basin before the lesson arrives.
for(const b of w.basins)b.t=125
Object.assign(c,{age:190,x:810,y:330,z:60})
T.exchange(w)
assert(q.cells.includes(c)&&m.offshore[0][0]===r)
assert.equal(m.records.length,0)
for(let i=0;i<125;i++){q.t++;D.tick(q,c);D.tick(p,copy)}
assert(r.outcome>0&&copy.places.records[0].outcome<0)
assert.equal(m.records.length,0)
for(const b of w.basins)b.t=375
Object.assign(c,{x:150,y:330,z:60})
T.exchange(w)
assert(p.cells.includes(c)&&m.records[0]===r)
const link=r.link
r=bite(-24)
assert.equal(r.link,link)
assert(r.outcome>0)
for(let i=0;i<145;i++){p.t++;D.tick(p,c)}
assert(r.outcome<0&&r.credit===2)
const past=r.outcome
p.frozen=true
bite(24)
for(let i=0;i<145;i++){p.t++;D.tick(p,c)}
assert.equal(r.outcome,past)
p.frozen=false
// Two identical sensory events with overlapping delays split the credit.
// No physical packet is passed to the spatial model.
D.empty(c.palate)
const a=bite(24)
a.front=90
p.t++
const b=bite(-24)
assert.notEqual(a.link,b.link)
D.feel(c.palate,1,'trace',null,(trace,share)=>M.digest(m,trace,share,1))
assert.equal(a.credit,2.5)
assert.equal(b.credit,.5)
assert.equal(b.outcome,.375)
const stale=c.palate.traces.at(-1)
m.records.shift()
const before=structuredClone(m)
M.digest(m,stale,1,-1)
assert.deepEqual(m,before)
// Off retains the historical rule, including after a saved-world reload.
p.navigation.outcomes=false
p.t++
const old=bite(24)
assert.equal(old.outcome,undefined)
assert.equal(c.palate.traces.at(-1).place,undefined)
const fresh={}
M.hatch(fresh)
assert.equal(fresh.places.records.length,0)
console.log('Delayed credit, migration, reversal, freeze, overlap, forgotten sites and legacy behavior passed')
