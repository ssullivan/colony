'use strict'
// Same six open oceans, founding bodies and budgets as the v100 pilot.
const {run,seeds}=require('./century-study.cjs')
const assert=require('node:assert/strict')
const modes=['fixedGate','blindGate','adaptive','trained','shuffled']
const withContext=m=>m==='trained'||m==='shuffled'
function summarize(row,founders){
 // The study compares the founding cohort in each role.
 delete row.grazers
 for(const role of ['hunters','grazers']){
  const totals=row[role]={histogram:[0,0,0,0],views:[0,0,0],passes:[0,0,0],
   energy:0,updates:0,meals:0,learnedChanges:0,forecasts:0,forecastChanges:0,
   ...(withContext(row.mode)?{compared:[0,0,0],flips:[0,0,0],revised:0,recalls:0,plans:0}:{})}
  for(const c of founders.filter(c=>!!c.hunter===(role==='hunters'))){
   const b=c.loop100,g=b.gate
   assert(g.w.every(Number.isFinite))
   assert.equal(b.passes,g.histogram.reduce((n,v,i)=>n+v*(i+1),0))
   assert.equal(b.looks,g.views.reduce((n,v)=>n+v,0))
   if(g.fixed)assert(g.w.every(v=>v===0)&&!g.learnedChanges)
   if(g.blind)assert(!g.forecasts&&!g.forecastChanges)
   for(const key in totals){
    if(Array.isArray(g[key]))g[key].forEach((v,i)=>totals[key][i]+=v)
    else totals[key]+=g[key]
   }
  }
  totals.energy=+totals.energy.toFixed(6)
 }
}
if(require.main===module){
 const [mode,seed]=process.argv.slice(2)
 assert(modes.includes(mode)&&seeds.includes(seed))
 console.log(JSON.stringify(run(mode,seed,1500,summarize)))
}
module.exports={modes}
