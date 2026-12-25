'use strict'
// Aggregate by ocean. Keep per-seed outcomes to show how uneven the effects are.
const {modes}=require('./depth-study.cjs'),pilot=require('./century-results.json')
const fs=require('node:fs'),assert=require('node:assert/strict')
const seeds=pilot.seeds,rows=[]
const dir=process.argv[2]
const sum=(list,key)=>list.reduce((s,r)=>s+r[key],0)
const round=value=>+value.toFixed(4)
function roleSummary(group,role){
 const metrics=group.map(row=>row[role])
 const bins=key=>metrics[0][key].map((_,i)=>metrics.reduce((n,g)=>n+g[key][i],0))
 const views=bins('views'),passes=bins('passes')
 const total={histogram:bins('histogram'),views,passes,means:views.map((n,i)=>n?round(passes[i]/n):null)}
 for(const key of ['updates','meals','learnedChanges','forecasts','forecastChanges','energy'])total[key]=round(sum(metrics,key))
 if(metrics[0].compared){
  for(const key of ['compared','flips'])total[key]=bins(key)
  for(const key of ['revised','recalls','plans'])total[key]=sum(metrics,key)
  assert.equal(total.revised,total.flips[0])
 }
 return total
}
const totals={}
for(const mode of ['once','loop',...modes]){
 const group=seeds.map(seed=>{
  const reference=pilot.rows.find(r=>r.seed===seed&&r.mode==='loop')
  if(!modes.includes(mode))return pilot.rows.find(r=>r.seed===seed&&r.mode===mode)
  const row=JSON.parse(fs.readFileSync(dir+'/'+mode+'-'+seed+'.json','utf8'))
  for(const key of ['start','opening','ticks','seed'])assert.equal(row[key],reference[key])
  assert.equal(mode,row.mode)
  assert(row.error>=0&&row.error<1e-5)
  for(const key of ['looks','passes']){
   const numbers=row.hunters[key==='looks'?'views':'passes']
   assert.equal(row[key],numbers.reduce((a,b)=>a+b))
  }
  rows.push(row)
  return row
 })
 const total=totals[mode]={}
 for(const key of ['alive900','alive','young','grazerFounders','looks','passes','absorbed','changed'])total[key]=round(sum(group,key))
 total.meanDepth=round(total.passes/total.looks)
 total.survivorsBySea=group.map(r=>r.alive)
 if(modes.includes(mode)){
  total.hunters=roleSummary(group,'hunters')
  total.grazers=roleSummary(group,'grazers')
 }
}
console.log(JSON.stringify({seeds,ticks:1500,sourceFixedDepth:'century-results.json',buckets:['single','clear','close'],totals,rows},null,2))
