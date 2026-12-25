'use strict'
// Paired by sea. Keep the original v100 census and the per-tick energy check.
const {run,seeds}=require('./century-study.cjs')
const assert=require('node:assert/strict')
function summarize(row,founders){
 for(const role of ['hunterMind','grazerMind']){
  const totals=row[role]={stops:[0,0,0,0],flips:[0,0,0],compared:[0,0,0],energy:0}
  for(const c of founders.filter(c=>!!c.hunter===(role==='hunterMind'))){
   const d=c.deliberation,g=c.loop100.gate
   assert([...d.model.flat(),...d.judge,...d.memory.flat(),...g.w,d.loss,d.priorLoss,d.judgeLoss].every(Number.isFinite))
   assert.deepEqual(d.stops,g.histogram)
   assert.equal(d.revised,g.revised)
   assert(d.predictions>=2*d.rounds&&d.predictions<=4*d.rounds)
   for(const k of ['lessons','stored','decisions','rounds','predictions','changed','revised','loss','priorLoss','judgeLoss','interrupted'])
    totals[k]=(totals[k]||0)+d[k]
   for(const k of ['stops','flips','compared']) (d[k]||g[k]).forEach((v,i)=>totals[k][i]+=v)
   totals.energy+=d.energy+g.energy
  }
  for(const k of ['energy','loss','priorLoss','judgeLoss'])totals[k]=+totals[k].toFixed(6)
 }
}
const [mode,seed,ticks]=process.argv.slice(2)
assert(['deliberate','noReview'].includes(mode)&&seeds.includes(seed))
console.log(JSON.stringify(run(mode,seed,Number(ticks)||900,summarize)))
