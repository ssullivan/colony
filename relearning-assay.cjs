'use strict'
const T=require('./relearning-trial'),R=require('./relearning'),{setup}=require('./plume-study.cjs')
const {seeds}=require('./relearning-study.cjs')
const empty=()=>Object.fromEntries(T.modes.map(k=>[k,0]))
const rows=[]
for(const seed of seeds){
 const w=R.enable(setup(seed))
 for(const rule of ['trace','ordered','fifo'])for(const crowded of [false,true])for(const site of [1,4,5]){
  const data={seed,site,rule,crowded,n:0,steps:Array.from({length:5},()=>({away:empty(),home:empty(),weight:0}))}
  for(const z of [15,45,105]){
   const env=T.prepare(w,site,z)
   for(const c of w.basins[0].cells)for(const bloom of [0,1]){
    const result=T.run(c,env,bloom,1+((c.id>>1)&1),crowded,rule)
    data.n++
    result.steps.forEach((s,i)=>{
     const row=data.steps[i]
     row.weight+=s.away.weight
     for(const place of ['away','home'])for(const mode of T.modes){
      const d=s[place][mode]*(result[place]===1?1:-1)
      row[place][mode]+=d>0?1:d<0?0:.5
     }
    })
   }
  }
  rows.push(data)
 }
}
console.log(JSON.stringify(rows,null,2))
