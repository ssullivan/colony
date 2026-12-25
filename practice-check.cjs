'use strict'
const assert=require('node:assert/strict')
const G=require('./grazing'),T=require('./grazing-trial'),P=G.practice
const p=T.pool('practice'),strong=p.cells[2],light=p.cells[3]
const snapshot=JSON.stringify(p)
const first=T.cruise(p,light,40,true)
const weak=first.memory,power=T.cruise(p,strong).memory
assert.equal(JSON.stringify(p),snapshot)
assert.deepEqual(first,T.cruise(p,light,40,true))
assert.equal(first.frames[7].updates,0)
assert.equal(first.frames[8].updates,1)
assert.equal(weak.updates,32)
assert.equal(P.command(T.cruise(p,strong,0).memory),P.cold)
assert(P.command(power)<P.cold&&P.command(weak)>P.cold)
const run=(c,cruise,train=false)=>T.swim(p,c,G.prior,'practice',{train,cruise,surge:-.14,radius:72,z:88})
assert(run(light,weak).bite&&!run(light,null).bite)
assert(run(strong,power).bite&&run(strong,weak).scattered)
const contact=run(light,weak,true)
assert(contact.lesson)
assert.equal(contact.lesson.old,G.goal/P.command(weak))
assert.equal(JSON.stringify(p),snapshot)
const baby={}
G.hatch(baby)
assert.equal(G.driveFor(baby.graze,'practice',true),.24)
assert.equal(G.driveFor({cruise:weak},'practice',false),.24)
assert.equal(G.driveFor({cruise:weak,last:contact.lesson,gain:contact.gain},'practice',true),G.command(contact.gain))
const clear={memory:true,forecast:true,reinforce:true}
const c={graze:baby.graze,hydro:{flow:[.33,0,0],touch:{raw:Array(14).fill(0)}}}
const a={thrust:.75}
for(const opt of [{frozen:true},{memory:false},{forecast:false},{reinforce:false}]){
 G.observe({...clear,...opt},c,a)
 assert.equal(c.graze.cruise,undefined)
}
G.observe(clear,{...c,hunter:true},a)
assert.equal(c.graze.cruise,undefined)
for(let i=0;i<20;i++)G.observe(clear,c,a)
const m=c.graze.cruise,copy=JSON.parse(JSON.stringify(c))
assert.equal(m.updates,12)
assert(m.weight<1)
for(const pupil of [c,copy])G.observe(clear,pupil,a)
assert.deepEqual(c,copy)
for(const op of [{grazing:{}},{integration:{next:{asleep:true}}},{rest:true}]){
 G.observe(clear,c,{...a,...op})
 assert.equal(m.steps,0)
 assert.equal(m.updates,13)
 G.observe(clear,c,a)
 assert.equal(m.steps,1)
}
c.hydro.touch.raw[6]=.5
G.observe(clear,c,a)
assert.equal(m.steps,0)
assert.equal(m.weight,copy.graze.cruise.weight)
c.hydro.touch.raw[6]=0
c.graze.last=contact.lesson
G.observe(clear,c,a)
assert.equal(m.steps,0)
G.hatch(c)
assert(!c.graze.cruise)
console.log('Private motor learning, first contact, erasure, cold start, interruptions, freeze and reload passed')
