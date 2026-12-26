'use strict'
process.env.COLONY_WIDTH='1440'
const assert=require('node:assert/strict')
const F=require('./frontier'),A=require('./patient'),I=require('./intercept'),R=require('./rivals'),web=require('./food-web')
const ids=p=>p.cells.map(c=>c.id)
for(const seed of ['delta','straits108-5']){
 const old=F.start(seed,'loop','coast')
 const w=F.start(seed,'loop','hunters')
 assert.equal(w.lifetimes.n,30)
 assert.equal(new Set(w.basins.flatMap(ids)).size,40)
 assert.deepEqual(old.basins.map(p=>p.cells.filter(c=>c.hunter).length),[2,1,1,1,1])
 for(const [i,p] of w.basins.entries()){
  assert.equal(p.cells.filter(c=>c.hunter).length,2)
  assert.equal(p.cells.filter(c=>!c.hunter).length,6)
  assert.equal(p.nursery.capacity,10)
  assert(ids(old.basins[i]).every(id=>ids(p).includes(id)))
  assert.equal(p.web.shoal.founders,old.basins[i].web.shoal.founders)
  assert.equal(p.web.pods.founders,old.basins[i].web.pods.founders)
  assert.equal(p.web.mysids.founders,old.basins[i].web.mysids.founders)
 }
 R.shared(I.enable(A.enable(w,'learn','learn'),108))
 const hunters=w.basins.flatMap(p=>p.cells.filter(c=>c.hunter))
 assert.equal(new Set(hunters.map(c=>c.rival.w)).size,10)
 assert.deepEqual(countByStyle(hunters),[4,2,3,1])
 for(let i=0;i<12;i++)F.advance(w)
 for(const p of w.basins)assert(Math.abs(web.audit(p).error)<1e-5)
 assert(hunters.some(c=>c.rival.encounters))
}
function countByStyle(hunters){
 return [0,1,2,3].map(i=>hunters.filter(c=>c.arms.style===i).length)
}
console.log('Ten hunters, original grazers, private learning, forage counts and energy balance passed')
