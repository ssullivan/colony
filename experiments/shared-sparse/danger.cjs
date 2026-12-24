'use strict'
// Descriptive audit of the only clear candidate for a follow-up. Break
// out rare new threats from continuing alarms and quiet intervals.
const {seeds}=require('./record.cjs')
const {replay}=require('./run.cjs')
const fs=require('node:fs'),path=require('node:path')
const groups=['Calm throughout','New threat','Alarm clears','Continuing alarm']
const policies=['native','bias','stock512','rich512']
const totals=groups.map(()=>({n:0,loss:{}}))
for(const seed of seeds){
 const {rows}=JSON.parse(fs.readFileSync(path.join(process.argv[2],seed+'.json'),'utf8'))
 for(const fish of rows){
  const predictions=policies.map(p=>replay(fish,p))
  let j=0
  for(const f of fish.frames)for(const e of f.events){
   if(e.head===0&&e.y){
    const g=totals[2*f.cues[6]+e.y[0]]
    g.n++
    policies.forEach((p,i)=>{
     const d=predictions[i][j].adjusted[0]-e.y[0]
     g.loss[p]=(g.loss[p]??0)+d*d
    })
   }
   j++
  }
 }
}
console.log('At issue / within 8 ticks, n, pooled MSE',...policies)
totals.forEach(({n,loss},k)=>console.log(groups[k],n,...policies.map(p=>(loss[p]/n).toFixed(6))))
