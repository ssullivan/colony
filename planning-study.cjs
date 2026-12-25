'use strict'
const J=require('./planning-trial.cjs'),assert=require('node:assert/strict')
const {seeds,run}=require('./century-study.cjs')
function flume(seed){
 const pool=J.pool(seed,4),rows=[]
 for(const c of pool.cells){
  const practice=J.practice(pool,c)
  for(const side of [-1,1])for(const heading of [-.14,.14]){
   for(const course of ['fork','close','clear'])for(const mode of ['planning','oneStroke','deliberate','swap','map']){
    if(mode==='swap'&&course!=='fork')continue
    const r=J.swim(pool,c,practice,mode,{heading,side,course,size:side*heading*18})
    assert(r.ticks<=130&&r.bumps>=0&&r.back<=r.away)
    rows.push({course,mode,...r})
   }
  }
 }
 const results={}
 for(const r of rows){
  const o=(results[r.course]??={})[r.mode]??={runs:0,correct:0,arrived:0,clean:0,bumps:0,retreated:0,backAndClean:0}
  o.runs++
  if(r.course==='fork')o.correct+=+r.correct
  else delete o.correct
  o.arrived+=+r.arrived;o.clean+=+r.clean;o.bumps+=r.bumps
  o.retreated+=+(r.back>0);o.backAndClean+=+(r.clean&&r.back>0)
 }
 return {seed,results}
}
function sea(seed,mode){
 assert(seeds.includes(seed)&&['oneStroke','planning'].includes(mode))
 const row=run(mode,seed,900,(row,fish)=>{
  for(const role of ['hunters','grazers']){
   const stats=row[role+'Planning']={}
   for(const c of fish.filter(c=>!!c.hunter===(role==='hunters'))){
    const d=c.deliberation,m=d.planning
    assert(Number.isFinite(d.loss)&&m.steps<=m.choices*4*4*m.horizon&&m.map.length<=48)
    for(const k of ['choices','blocked','detours','back','steps'])stats[k]=(stats[k]||0)+m[k]
   }
  }
 })
 return row
}
if(require.main===module){
 const [kind,seed]=process.argv.slice(2)
 console.log(JSON.stringify(kind==='flume'?flume(seed):sea(seed,kind)))
}
module.exports={flume,sea}
