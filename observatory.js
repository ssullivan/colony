'use strict'

// Start independent copies of the same founders. No mutation or transfer
// between ponds. Weather and spawn attempts have independent seeded streams.
const Observatory=(()=>{
 const core=typeof module==='undefined'?{pond,step,calibrate}:require('./pond.js')
 const controls={neural:'Neural steering',planner:'Planner steering',frozen:'Learning off',context:'No local tastes',routes:'No return routes',same:'Identical control'}
 function create(seed,control='frozen',architecture='mixed',habitat='intelligence'){
  const a=core.pond(seed,true,architecture,habitat,true,true)
  a.assay={ticks:0,meals:0,intake:0,error:0,safe:0,flips:0,recovered:0,
   newRegion:0,transfer:0,retained:0,returns:0,solved:0,attempts:0}
  for(const c of a.cells)core.calibrate(c)
  const b=structuredClone(a)
  if(a.column&&(control==='neural'||control==='planner'))b.authority=control
  if(control==='frozen')b.frozen=true
  if(control==='context')b.context=false
  if(control==='routes')b.routes=false
  return [a,b]
 }
 function report(pool){
  const living=pool.cells.length
  return {...pool.assay,living,births:pool.births-54,
   offspring:pool.cells.filter(c=>c.gen>0).length}
 }
 function advance(pair,end){
  for(const pool of pair)while(pool.cells.length&&pool.t<end)core.step(pool)
  return pair.map(report)
 }
 function merge(totals,scores){
  if(!totals)return scores.map(s=>({...s}))
  scores.forEach((s,i)=>{
   for(const k in s)totals[i][k]+=s[k]
  })
  return totals
 }
 return {create,report,advance,merge,controls}
})()
if(typeof module!=='undefined')module.exports=Observatory
