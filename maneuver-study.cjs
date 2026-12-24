'use strict'

// Observer-only feasibility check. Do eight ticks of motor intervention
// produce distinguishable future sensations in the existing combined brain?
const {setup}=require('./plume-study.cjs')
const {seeds}=require('./relearning-study.cjs')
const followup=['delta','shelf','kelp','tide','coral','inlet','shoal','mangrove','seagrass','atoll','brine','lagoon']
const R=require('./relearning'),T=require('./passage'),A=require('./arms')
const {find}=require('./judgment-trial')
const horizons=[8,40,120]
function branch(w,id,move){
 const copy=structuredClone(w),{c}=find(copy,id)
 const act=A.act,samples={}
 let applied=0,interrupted=false,died=null,hazard
 // Each run lives in a dedicated Node process. Intercept the final
 // motor command after predation responses, before movement and learning.
 try{
  A.act=function(p,animal,a,danger){
   act(p,animal,a,danger)
   if(animal!==c)return
   hazard=+a.integration.sky.hazard
   if(applied>=8||interrupted)return
   if(a.integration.next.asleep||hazard||a.evade||c.body.distress>.35){
    interrupted=true
    return
   }
   if(move==='ease')a.thrust*=.35
   if(move==='rise')a.dive=Math.max(-1,a.dive-.75)
   applied++
  }
  for(let t=1;t<=120;t++){
   T.advance(copy)
   if(!find(copy,id)){died=t;break}
   if(horizons.includes(t)){
    const {hunger,breath,distress,pressure}=c.body
    samples[t]={hunger,breath,distress,nausea:c.gut.nausea,hazard,pressure}
   }
  }
 }finally{A.act=act}
 return {move,applied,interrupted,died,samples}
}
function run(seed){
 const w=R.enable(setup(seed),'ordered')
 for(let t=0;t<300;t++)T.advance(w)
 const effort=followup.includes(seed)
 const candidates=w.basins.flatMap(p=>p.cells).filter(c=>!c.hunter&&!c.temporal.asleep)
 const [subject]=candidates.sort((a,b)=>(effort?b.body.breath-a.body.breath:0)||a.id-b.id)
 if(!subject)return {seed,branches:[]}
 const id=subject.id
 return {seed,id,effort,initialBreath:subject.body.breath,branches:['normal','ease','rise'].map(move=>branch(w,id,move))}
}
function summarize(rows){
 const range=values=>Math.max(...values)-Math.min(...values)
 for(const t of horizons){
  const complete=rows.filter(r=>r.branches.length===3&&r.branches.every(b=>b.applied===8&&b.samples[t]))
  const spans=complete.map(r=>{
   const outcomes=r.branches.map(b=>b.samples[t])
   return Object.keys(outcomes[0]).map(k=>range(outcomes.map(a=>a[k])))
  })
  console.error(rows[0].effort?'highest effort':'lowest ID',t,{complete:complete.length,aboveThreshold:spans.filter(s=>Math.max(...s.slice(0,5))>.05).length,
   bySense:['hunger','breath','distress','nausea','hazard','pressure'].map((k,i)=>[k,spans.filter(s=>s[i]>.05).length])})
 }
}
if(require.main===module){
 if(process.argv[2])console.log(JSON.stringify(run(process.argv[2])))
 else{
  const launch=require('node:util').promisify(require('node:child_process').execFile)
  async function group(list){
   const rows=await Promise.all(list.map(async seed=>JSON.parse((await launch(process.execPath,[__filename,seed])).stdout)))
   summarize(rows)
   return rows
  }
  ;(async()=>console.log(JSON.stringify([...await group(seeds),...await group(followup)],null,2)))()
 }
}
module.exports={branch,run,summarize}
