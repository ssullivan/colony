'use strict'
const {setup,seeds}=require('./plume-study.cjs'),trial=require('./plume-trial')
const rows=[]
for(const seed of seeds){
 const w=setup(seed)
 for(const site of [5,4,1])for(const z of [15,45,105]){
  const env=trial.prepare(w,z,site)
  const ticks=trial.times.map(t=>({t,n:0,full:0,guard:0,plain:0}))
  for(const c of w.basins[0].cells){
   for(const r of trial.run(c,env,c.id%2))r.curve.forEach((v,i)=>{
    const tick=ticks[i]
    tick.n++
    for(const key of ['full','plain','guard']){
     const d=r.better===1?v[key]:-v[key]
     tick[key]+=d>0?1:d<0?0:.5
    }
   })
  }
  rows.push({seed,site,z,ticks})
 }
}
console.log(JSON.stringify(rows,null,2))
