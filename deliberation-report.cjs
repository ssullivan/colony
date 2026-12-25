'use strict'
const {seeds}=require('./century-study.cjs')
const fs=require('node:fs'),assert=require('node:assert/strict')
const modes=['deliberate','noReview']
const rows=modes.flatMap(mode=>seeds.map(seed=>{
 const row=JSON.parse(fs.readFileSync(process.argv[2]+'/'+mode+'-'+seed+'.json','utf8'))
 assert(row.seed===seed&&row.mode===mode&&row.ticks===900)
 return row
}))
const totals={}
for(const mode of modes){
 const group=rows.filter(r=>r.mode===mode),out=totals[mode]={}
 for(const k of ['alive600','alive900','grazerFounders','hunterTicks','fish','pods','mysids'])
  out[k]=group.reduce((s,r)=>s+r[k],0)
 for(const key of ['hunterMind','grazerMind']){
  const sum=k=>group.reduce((s,r)=>s+r[key][k],0)
  const rate=(x,y)=>+(x/y).toFixed(6)
  const rmse=k=>+Math.sqrt(sum(k)/(6*sum('lessons'))).toFixed(6)
  out[key]={decisions:sum('decisions'),repeated:sum('decisions')-group.reduce((s,r)=>s+r[key].stops[0],0),
   revised:sum('revised'),meanRounds:rate(sum('rounds'),sum('decisions')),lessons:sum('lessons'),
   stored:sum('stored'),priorRMSE:rmse('priorLoss'),modelRMSE:rmse('loss'),
   judgeRMSE:+Math.sqrt(sum('judgeLoss')/sum('lessons')).toFixed(6)}
 }
}
console.log(JSON.stringify({seeds,ticks:900,totals,rows},null,2))
