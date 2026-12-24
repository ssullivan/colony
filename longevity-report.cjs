'use strict'
const L=require('./longevity')
const {mean}=L
function report(data){
 const out=L.assess(data),{rows,standard:a,long:b}=out
 // Paired percentile intervals. A draw always carries both populations.
 let state=0x56f1a850
 const draws=Array.from({length:20000},()=>rows.map(()=>{
  state=(Math.imul(state,1664525)+1013904223)>>>0
  return rows[Math.floor(rows.length*state/4294967296)]
 }))
 const interval=(key,ratio)=>{
  const dist=draws.map(d=>{
   const first=mean(d,r=>r.standard[key]),second=mean(d,r=>r.long[key])
   return ratio?second/first:second-first
  }).sort((x,y)=>x-y)
  return [dist[499],dist[19499]]
 }
 const fmt=x=>x.toFixed(5)
 console.log('Outcome, original, long, difference and paired 95% interval')
 for(const key of Object.keys(a)){
  console.log(key,...[a[key],b[key],b[key]-a[key],...interval(key,false)].map(fmt))
 }
 console.log('Ratios and paired 95% intervals')
 for(const key of ['median','exact','grazers','lastGrazers']){
  console.log(key,...[b[key]/a[key],...interval(key,true)].map(fmt))
 }
 console.log('Counts of seeds with hunters at the end',rows.filter(r=>r.standard.present).length,out.hunters)
 console.log('Seeds with longer median',rows.filter(r=>r.long.median>r.standard.median).length)
 console.log('Unreached medians',rows.filter(r=>r.standard.censored).length,rows.filter(r=>r.long.censored).length)
 console.log('Energy depletion share of deaths',...[a,b].map(g=>fmt(g.starved/(g.starved+g.hunted))))
 console.log('Passed life, grazers, hunters',out.gates,'Adopt long lives',out.passed)
 for(const r of rows)console.log(r.seed,...[r.standard,r.long].flatMap(g=>[g.median,g.grazers.toFixed(1),g.lastGrazers,g.lastHunters]))
 return out
}
if(require.main===module)report(require('./longevity-results.json'))
module.exports={report}
