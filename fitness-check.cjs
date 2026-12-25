'use strict'
const assert=require('node:assert/strict')
const {setup,arms,intervene}=require('./fitness-study.cjs')
const T=require('./passage'),D=require('./dreaming'),S=require('./social')
const M=require('./tasting'),G=require('./digestion')
const w=setup('fitness-audit'),hooks=[D.update,S.finish,M.contact,G.tick]
const all=world=>world.basins.flatMap(p=>p.cells)
assert.equal(all(w).length,108)
assert.equal(w.lifetimes.n,93)
assert(w.basins.every(b=>b.liquid&&b.navigation.trail&&b.navigation.outcomes&&b.hydro.optic==='split'&&b.nursery.mode==='long'))
assert.throws(()=>intervene('unknown'))
for(const arm of arms){
 const world=structuredClone(w)
 const undo=intervene(arm)
 try{
  // Deliver a controlled sleep onset without affecting an experimental sea.
  const t=structuredClone(all(world)[0].temporal)
  for(let i=0;i<24;i++)D.encode(t.mind,Array(12).fill(1),1)
  t.asleep=true;t.age=201
  D.update(t,{},0,2,false)
  assert(t.mind.trial)
  assert.equal(t.mind.dreams,+(arm!=='noDream'))
  for(let i=0;i<144;i++)T.advance(world)
  const fish=all(world)
  const any=f=>fish.some(f)
  assert(any(c=>c.temporal.mind.social.completed))
  assert.equal(any(c=>c.temporal.mind.social.w.channel.some(Boolean)),arm!=='noTrust')
  assert(any(c=>c.palate.samples))
  assert.equal(any(c=>c.palate.flavor[0].some(Boolean)),arm!=='noTaste')
  assert.equal(any(c=>c.mouth.coating.value.some(Boolean)),arm!=='noTaste')
  assert.equal(any(c=>c.mouth.fast.some(row=>row.some(Boolean))),arm!=='noTaste')
  assert(any(c=>c.temporal.mind.dream.input.length))
  assert(any(c=>c.fly.model.weights.some(Boolean)))
  assert(any(c=>c.gut.packets.length))
 }finally{undo()}
 assert.deepEqual([D.update,S.finish,M.contact,G.tick],hooks)
}
console.log('Five basins, private controls, waking and sparse learning, active gut and hook cleanup passed')
