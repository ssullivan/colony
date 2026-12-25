'use strict'
// Short follow-up on the 2,048-cell circuit. Compare
// with the identical starting state from fitness-study at the same time.
const {seeds,setup}=require('../../fitness-study.cjs')
const T=require('../../passage'),A=require('./memory'),assert=require('node:assert/strict')
const ticks=900
function run(seed){
 const w=setup(seed)
 const start=require('node:crypto').createHash('sha256').update(JSON.stringify(w)).digest('hex')
 A.enable(w,2048)
 const curve=[]
 for(let t=1;t<=ticks;t++){
  T.advance(w)
  if(t%300===0)curve.push([t,w.lifetimes.alive,w.lifetimes.adultYoung])
 }
 assert(w.basins.some(p=>p.cells.some(c=>c.fly.association?.count[0])))
 return {seed,start,width:2048,curve}
}
if(require.main===module){
 const seed=seeds[Number(process.argv[2])-1]
 assert(seed)
 console.log(JSON.stringify(run(seed)))
}
module.exports={run,ticks}
