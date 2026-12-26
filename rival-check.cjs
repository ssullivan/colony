'use strict'
process.env.COLONY_WIDTH='1440'
const assert=require('node:assert/strict'),R=require('./rivals'),P=require('./pond'),S=require('./rival-school.cjs')
const W=require('./food-web')
const b=S.setup(),[c,o]=b.cells
const trained=S.school()
for(const d of [40]){
 const decisions=name=>trained.filter(t=>t.d===d&&t.name===name).map(t=>t.trials.at(-1).choice)
 assert.deepEqual(decisions('regular'),['avoid','ignore','hunt'])
 assert.deepEqual(decisions('reverse'),['hunt','ignore','avoid'])
}
for(const t of trained){
 assert(t.trials.every(r=>r.range===t.trials[0].range&&r.size===t.trials[0].size))
}
assert(trained.some(t=>t.trials[0].choice==='hunt'&&t.trials[1].choice==='ignore'))
// Same retinal image, different physical bodies. No hidden length in the policy.
const h=structuredClone(o)
h.age++
assert.notEqual(R.size(o),R.size(h))
const image=v=>R.image(c,v,45,0,0,45,0)
assert.deepEqual(image(o),image(h))
const a=R.estimate(null,image(o))
assert.notEqual(a.size,R.size(o))
const v=R.estimate(a,R.image(c,o,45,0,0,45,1))
assert(v.same&&v.size!==R.estimate(null,R.image(c,o,45,0,0,45,1)).size)
assert(!('id' in a||'style' in a||'age' in a))
const x=structuredClone(c)
assert.deepEqual(P.decide(b,c).rival108,P.decide(b,c).rival108)
assert.deepEqual(x,c)
const measure=p=>W.audit(p).error
const before=measure(b)
assert(R.fits(c,o))
P.step(b)
assert.equal(c.rival.meals,1)
assert(!b.cells.includes(o))
assert(c.diet100.meals.every(n=>n===0))
assert(c.palate.traces.at(-1).rival108)
for(let i=0;i<90;i++)P.step(b)
assert(c.rival.lessons>0)
assert(Math.abs(measure(b)-before)<1e-5)
const p=S.setup(),[u,z]=p.cells
u.arms.power=0;u.morph100.build=0
assert(!R.fits(u,z))
const old=measure(p)
P.step(p)
assert.equal(u.rival.rebuffed,1)
assert(u.rival.updates>0&&u.pain.hits>0&&p.cells.includes(z))
assert(Math.abs(measure(p)-old)<1e-5)
p.memory=false
P.step(p)
assert.equal(u.rival.updates,0)
const freeze=S.setup()
freeze.rivals.mode='fixed'
P.step(freeze)
assert.equal(freeze.cells[0].rival.updates,0)
const q=S.setup(),[y,r]=q.cells
r.x=y.x+16
assert(!P.decide(q,y).victim)
r.x=y.x+10
y.digest=4
assert(!P.decide(q,y).victim)
y.digest=0;r.parent=y.id
assert(!P.decide(q,y).rival108)
r.parent=null;q.predation=false
assert(!P.decide(q,y).rival108)
const child={}
R.hatch(child)
assert(child.rival.w.flat().every(n=>n===0))
console.log('Twin reversal, ignore, uncertain size, repeatability, real capture, failed gape, injury, gut, energy, kinship and controls passed')
