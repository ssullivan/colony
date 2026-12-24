'use strict'
const assert=require('node:assert/strict')
const {pond,initializeBrains,setPredation,step,decide}=require('./pond')
const arms=require('./arms')
function make(seed='delta'){
 const p=pond(seed,true,'mixed','column',true,true)
 setPredation(p,true)
 return p
}
function scene(){
 const p=make()
 const [h,c,n]=p.cells
 p.cells=[h,c,n]
 p.food=[];p.currents=false;p.supply=0
 for(const [i,o] of p.cells.entries())Object.assign(o,{x:100+60*i,y:60,z:110,age:300,e:78,a:0})
 return {p,h,c,n}
}
{
 const p=make()
 assert.deepEqual(arms.stats(p).counts,[3,2,2])
 assert.equal(p.cohorts[0].hunter.n,4)
 assert.deepEqual(p.history[0].arms,arms.stats(p))
 const saved=JSON.stringify(p)
 for(const c of p.cells)decide(p,c,[])
 assert.equal(JSON.stringify(p),saved)
 const old=JSON.parse(saved)
 delete old.race
 for(const c of old.cells)delete c.arms
 const coords=old.cells.map(c=>[c.id,c.x,c.y,c.z,c.e,c.hunter])
 initializeBrains(old)
 assert.deepEqual(old.cells.map(c=>[c.id,c.x,c.y,c.z,c.e,c.hunter]),coords)
 assert(old.cells.every(c=>c.arms))
 const before=JSON.stringify(p.cells.map(c=>c.arms))
 setPredation(p,false)
 assert(!decide(p,p.cells[0]).behavior)
 setPredation(p,true)
 assert.equal(JSON.stringify(p.cells.map(c=>c.arms)),before)
}
{
 const {p,h,c,n}=scene()
 h.arms.style=2
 assert(arms.lit(h))
 const a=decide(p,c)
 assert.equal(a.behavior,'Drawn to light')
 assert.equal(a.meal,-1)
 h.z=100
 assert(!arms.lit(h))
 assert.notEqual(decide(p,c).behavior,'Drawn to light')
 h.air=.1
 assert.equal(decide(p,h).behavior,'Surfacing')
 Object.assign(h,{air:1,x:550,y:305,z:127})
 h.arms.style=1
 assert.equal(decide(p,h).behavior,'In cover')
 assert(!arms.visible(c,h,50**2,100))
 Object.assign(c,{x:578,y:305,z:127})
 assert.equal(decide(p,h).behavior,'Striking')
 c.arms.pattern=1
 assert(!arms.visible(h,c,60**2,100))
 c.arms.pattern=0
 assert(arms.visible(h,c,60**2,100))
 assert(!arms.visible(n,h,40**2,90))
}
{
 const {p,h,c,n}=scene()
 h.x=955;h.z=c.z=n.z=25
 c.x=15;n.x=76;n.arms.school=1
 assert.equal(decide(p,c).behavior,'Fleeing')
 assert.equal(decide(p,n).behavior,'Schooling')
 step(p)
 assert(c.alarm.x>0)
 assert.equal(decide(p,n).behavior,'Following alarm')
 h.x=410
 step(p)
 assert(!n.alarm&&!c.alarm)
 assert.equal(p.race.alarms,1)
}
{
 const {p,h,c}=scene()
 c.x=h.x;c.arms.spines=1;h.arms.power=0
 p.race.state=0
 step(p)
 assert.equal(p.race.blocks,1)
 assert.equal(p.hunts,0)
 assert(h.digest>0&&c.flare>p.t)
 assert(!decide(p,h).victim)
 h.digest=0;c.arms.spines=0
 step(p)
 assert.equal(p.hunts,1)
 assert.deepEqual(p.race.kills,[1,0,0])
 assert(!p.cells.includes(c))
}
{
 const {p,h}=scene()
 p.race.fixedRoles=true
 h.due=1
 step(p)
 const child=p.cells.find(c=>c.parent===h.id)
 assert(child.hunter&&child.originalHunter)
 assert.notDeepEqual(child.arms,h.arms)
 for(const k of ['power','school','pattern','spines']){
  assert(Math.abs(h.arms[k]-child.arms[k])<=.18)
 }
 const styles=new Set()
 for(let i=0;i<300;i++){
  const o={}
  arms.inherit(p,o,h)
  styles.add(o.arms.style)
 }
 assert.equal(styles.size,3)
}
{
 const p=make()
 for(let j=0;j<320;j++)step(p)
 const restored=initializeBrains(JSON.parse(JSON.stringify(p)))
 for(let j=0;j<400;j++){step(p);step(restored)}
 assert.deepEqual(JSON.parse(JSON.stringify(restored)),JSON.parse(JSON.stringify(p)))
 assert(p.race.alarms>0&&p.race.blocks>0&&p.hunts>0)
 assert.equal(p.hunts,p.race.kills.reduce((a,b)=>a+b,0))
}
console.log('Hunter styles, lures, camouflage, alarms, defense, inheritance, migration and deterministic replay passed')
