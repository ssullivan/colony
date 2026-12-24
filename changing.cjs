const assert=require('node:assert/strict')
const {pond,step,decide}=require('./pond')
const rules=require('./changing')
const experiments=require('./ecosystems')
const p=pond('nursery',true,'classic','changing')
p.supply=0;p.food=[];p.currents=false
const c=p.cells[0]
p.cells=[c]
Object.assign(c,{x:660,y:219,a:0,e:180,age:178})
assert(decide(p,c).targets[0].cue)
step(p)
assert.equal(c.due,undefined)
step(p)
assert.equal(c.due,77)
const loss=structuredClone(p)
loss.cells[0].e=.01
step(loss)
assert.equal(loss.cells.length,0)
while(p.t<76)step(p)
assert.equal(p.cells.length,1)
step(p)
assert.equal(p.cells.length,2)
const child=p.cells[1]
assert.equal(child.age,0)
assert.equal(child.e,55)
assert.equal(child.parent,c.id)
assert(!child.tastes&&!child.due&&!c.due)
for(const t of [50,100,180,200,500]){
 p.t=t;p.weather=rules.conditions(p)
 assert.equal(p.weather.bloom,t%400>=100&&t%400<180)
 if(t===200)assert(rules.range(p,c)<33)
}
assert.equal(rules.eat(p,c,{kind:1}),-6)
assert(rules.taste(c,{kind:1},500)<0)
assert.equal(rules.taste(c,{kind:1},740),0)
assert.equal(rules.eat(p,c,{kind:2}),38)
c.age=5999
step(p)
assert(!p.cells.includes(c))
const a=experiments.create('delta','changing'),b=experiments.create('delta','control')
for(let i=0;i<a.cells.length;i+=2){
 for(const key of ['x','y','g','e','brain'])assert.deepEqual(a.cells[i][key],a.cells[i+1][key])
 assert(!!a.cells[i].deep!==!!a.cells[i+1].deep)
}
assert.deepEqual(a.food,b.food)
experiments.advance(a,190)
const restored=JSON.parse(JSON.stringify(a))
experiments.advance(restored,310)
experiments.advance(a,310)
assert(JSON.stringify(a)===JSON.stringify(restored))
assert(a.cells.some(c=>c.learned?.trace.some(v=>v!==0)))
assert(a.cells.every(c=>Number.isFinite(c.e)))
console.log('Environment, delayed birth, age, diet, matching, learning and save replay passed')
