'use strict'

// Archive all and only the three-way trials with differing survival.
// Verify the 40-tick scores and every later endpoint before rounding
// the intermediate positions for the browser.
const assert=require('node:assert/strict')
const {create}=require('./passage-study.cjs'),T=require('./passage')
const J=require('./judgment'),U=require('./undertow'),Trial=require('./judgment-trial')
const cases=require('./judgment-followup.json').filter(r=>r.outcomes.some(o=>o.died)&&r.outcomes.some(o=>!o.died))
function replay({seed,t,id,outcomes}){
 const w=J.enable(U.enable(create(seed,true)))
 while(w.basins[0].t<t)T.advance(w)
 const {arm,branches}=require('./judgment-results.json').find(r=>r.seed===seed&&r.policy==='utility').forks.find(f=>f.t===t&&f.id===id)
 const trials=outcomes.map((expected,i)=>{
  const sim=Trial.begin(w,id,i,Trial.horizon)
  while(sim.step()){}
  const r=sim.result(),end=r.path.at(-1)
  assert.equal(r.reward??r.status,branches[i])
  assert.deepEqual(r.died?{died:r.died}:{hunger:end.hunger,distress:end.distress,basin:end.i,x:end.x,y:end.y,z:end.z},expected)
  for(const o of r.path)for(const k of Object.keys(o))o[k]=+o[k].toFixed(4)
  return r
 })
 return {seed,t,id,arm,trials}
}
console.log(JSON.stringify(cases.map(replay)))
