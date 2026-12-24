'use strict'
const W=require('./waters'),M=require('./tasting'),study=require('./tasting-study.cjs')
const seeds=Array.from({length:8},(_,i)=>'shelf-'+i)
const modes=Object.keys(W.names)
function run(seed,mode){
 let mask
 const counts={prior:0,inverted:0,different:0,better:0,worse:0,delta:0}
 const r=study.run(seed,mode,{
  setup(w){
   W.enable(M.enable(w),mode)
   mask=w.basins[0].waters.mask
  },
  observe(p,c,f,e){
   if(e.evidence>0)counts.prior++
   if(e.slope<0)counts.inverted++
   // Compare a single choice with the same fish's history pooled
   // across odors. The observer reads the core only after the choice.
   const shared=W.decide(c.mouth.lessons,e.odor,'pooled',e.b,e.hunger,e.prior)
   if(shared.spit!==e.spit){
    counts.different++
    if(e.spit===(f.payload<0))counts.better++
    else counts.worse++
    counts.delta+=e.spit?-f.payload:f.payload
   }
  }
 })
 return {...r,mask,...counts}
}
if(require.main===module){
 if(process.argv[2])console.log(JSON.stringify(run(process.argv[2],process.argv[3])))
 else{
  const exec=require('node:util').promisify(require('node:child_process').execFile)
  const jobs=seeds.flatMap(s=>modes.map(m=>[s,m])),rows=[]
  let next=0
  async function worker(){
   while(next<jobs.length){
    const i=next++
    const {stdout}=await exec(process.execPath,[__filename,...jobs[i]])
    const r=rows[i]=JSON.parse(stdout)
    console.error(r.seed,r.mode,r.mask,r.samples,r.inverted,r.different,r.bad,r.alive)
   }
  }
  Promise.all(Array.from({length:6},worker)).then(()=>console.log(JSON.stringify({ticks:study.ticks,rows})))
 }
}
module.exports={seeds,modes}
