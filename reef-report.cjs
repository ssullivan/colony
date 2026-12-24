'use strict'
const assert=require('node:assert/strict')
const {seeds,modes}=require('./waters-study.cjs')
const sum=a=>a.reduce((n,v)=>n+v,0)
const mean=a=>sum(a)/a.length
const round=x=>+x.toFixed(3)
function interval(d){
 const m=mean(d),n=d.length
 const e=({6:2.571,8:2.365,12:2.201})[n]*Math.sqrt(sum(d.map(v=>(v-m)**2))/(n*(n-1)))
 return [round(m),round(m-e),round(m+e)]
}
function report(rows,seeds,modes,metrics){
 assert.equal(rows.length,seeds.length*modes.length)
 const ref={}
 for(const mode of modes){
  const group=seeds.map(seed=>rows.find(r=>r.mode===mode&&r.seed===seed))
  const avg={},diff={}
  for(const [k,f] of Object.entries(metrics)){
   const series=group.map(f)
   assert(series.every(Number.isFinite))
   avg[k]=round(mean(series))
   if(ref[k])diff[k]=interval(series.map((v,i)=>ref[k][i]-v))
   else ref[k]=series
  }
  console.log(mode,avg)
  if(mode!==modes[0])console.log(modes[0]+' minus '+mode,diff)
 }
}
const swimming={survival:r=>100*r.alive/r.n,net:r=>r.net/r.n,retained:r=>r.retained/r.n,bad:r=>r.bad/r.n,good:r=>(r.bites-r.bad)/r.n}
const waters=require('./waters-results.json'),reef=require('./reef-results.json')
for(const study of [waters,reef]){
 assert.equal(study.ticks,600)
 for(const r of study.rows){
  assert.equal(r.n,94)
  assert(Math.abs(r.absorbed+r.gut-r.swallowed)<1e-6)
  assert(r.lived>0&&r.alive>=0&&r.alive<=r.n&&r.lived<=r.n*600)
 }
}
for(const seed of seeds){
 const group=waters.rows.filter(r=>r.seed===seed)
 assert.equal(new Set(group.map(r=>r.mask)).size,1)
 for(const r of group){
  assert.equal(r.better+r.worse,r.different)
  if(r.mode==='pooled')assert.equal(r.different,0)
  if(r.mode==='fixed')assert.equal(r.flips,0)
 }
}
report(waters.rows,seeds,modes,swimming)
const local=waters.rows.filter(r=>r.mode==='local')
for(const k of ['samples','inverted','different','better','worse','delta'])console.log(k,sum(local.map(r=>r[k])))
const course=require('./ledge-results.json')
assert(course.every(r=>r.lessons<=24&&r.rows.every(x=>x.n===96&&x.passes<=96)))
const trials=course.flatMap(r=>r.rows.map(x=>({...x,seed:r.seed})))
report(trials,require('./ledge-study.cjs').seeds,['recall','reactive','swapped'],{
 pass:r=>100*r.passes/r.n,steps:r=>r.steps/r.n,bumps:r=>r.bumps/r.n,back:r=>r.reverse/r.n
})
for(const mode of ['recall','reactive','swapped'])console.log(mode,sum(trials.map(r=>r.mode===mode?r.passes:0)))
report(reef.rows,require('./reef-study.cjs').seeds,['recall','reactive'],swimming)
const free=reef.rows.filter(r=>r.mode==='recall')
for(const k of ['learners','users','recalls','backers','bumps','reverse'])console.log(k,sum(free.map(r=>r[k])))
