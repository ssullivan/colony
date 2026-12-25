'use strict'
const {setup}=require('./coast-study.cjs')
const assert=require('node:assert/strict'),K=require('./kelp'),P=require('./pond'),T=require('./passage')
const W=require('./food-web')
const w=setup('delta')
W.enable(w,{shoal:'learn'})
const start=w.basins.map(p=>W.inventory(p))
K.shores(w)
assert.deepEqual(w.basins.map(p=>W.inventory(p)),start)
assert.deepEqual(w.basins.map(p=>p.shore95.sites.length),[4,2,4,2,4])
for(const p of w.basins){
 for(const i of p.shore95.sites){
  const bed=p.forest.beds[i],c={x:bed.x,y:bed.y,z:K.bottom(bed)-10}
  assert(K.atShore(p,c))
  assert(!require('./ledges').resolve(p.ledges,{...c},7))
  assert(!K.atShore(p,{...c,z:K.bottom(bed)+2}))
 }
}
const trial=structuredClone(w.basins[4])
const h=trial.cells.find(c=>c.hunter),f=trial.cells.find(c=>!c.hunter)
const b=trial.forest.beds[trial.shore95.sites[0]]
trial.cells=[h,f];trial.web.shoal.fish=[]
Object.assign(f,{x:b.x,y:b.y,z:K.bottom(b)-10,age:0})
Object.assign(h,{x:f.x+12,y:f.y,z:f.z,a:Math.PI,age:500})
assert.equal(P.decide(trial,h).victim,f)
const clone=JSON.parse(JSON.stringify(w))
for(let i=0;i<32;i++){
 T.advance(w);T.advance(clone)
 for(const p of w.basins)assert(Math.abs(W.audit(p).error)<1e-5)
}
assert(JSON.stringify(w)===JSON.stringify(clone))
console.log('16 beds, submerged roots, close strikes, starting biomass, replay and web accounting passed')
