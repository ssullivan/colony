'use strict'
const {setup}=require('../fitness-study.cjs'),R=require('../living-reef'),P=require('../pond')
const {create}=require('./recorder'),assert=require('node:assert/strict')
function collect(seed,ticks=320,basin=0){
 const w=R.enable(setup(seed)),p=w.basins[basin]
 assert(p&&Number.isInteger(ticks)&&ticks>0)
 const rec=create(2048,8192),sent=[0,0,0],heard=[0,0,0],changed=[0,0,0]
 let last=0
 for(let t=0;t<ticks;t++){
  P.step(p,null,rec)
  // A sound can last 15 ticks including travel. Count finished
  // transmissions once, before eviction. Skip the right-censored tail.
  let done=last
  for(let i=rec.records.length-1;i>=0;i--){
   const e=rec.records[i]
   if(e.serial<=last)break
   if(p.t-e.t<16)continue
   const k=['scent','sound','light'].indexOf(e.kind)
   sent[k]++;heard[k]+=e.receivers.length
   changed[k]+=e.receivers.filter(c=>c.changed).length
   done=Math.max(done,e.serial)
  }
  last=done
 }
 return {seed,ticks,basin,sent,heard,changed,samples:rec.samples}
}
if(require.main===module){
 const [seed,t,b]=process.argv.slice(2)
 console.log(JSON.stringify(collect(seed,t?+t:320,b?+b:0)))
}
module.exports={collect}
