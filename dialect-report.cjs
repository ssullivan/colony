'use strict'
const assert=require('node:assert/strict')
const data=require('./dialect-results.json')
const {arms,seeds}=require('./dialect-study.cjs')
const sum=(rows,f)=>rows.reduce((s,r)=>s+f(r),0)
const mean=(rows,f)=>sum(rows,f)/rows.length
const fmt=x=>x.toFixed(5)
function interval(d){
 assert.equal(d.length,16)
 const avg=mean(d,x=>x)
 const width=2.131*Math.sqrt(mean(d,x=>(x-avg)**2)/(d.length-1))
 return [avg,avg-width,avg+width].map(fmt).join(' ')
}
const groups=Object.fromEntries(arms.map(a=>[a,seeds.map(s=>data.find(r=>r.seed===s&&r.arm===a))]))
const metrics={stings:r=>r.stings/r.n,direct:r=>10*(r.visits-2*r.stings)/r.n,
 alive:r=>100*r.alive/r.n,reserves:r=>r.energy/r.n,births:r=>r.births/r.n}
assert.equal(data.length,seeds.length*arms.length)
for(const [arm,rows] of Object.entries(groups)){
 assert.equal(sum(rows,r=>r.quick),8)
 for(const r of rows){
  assert(r.n===93&&r.quick===groups.neutral.find(v=>v.seed===r.seed).quick)
  for(const b of [r.same,r.other]){
   assert(b.known<=b.n&&b.n>0&&b.loss.neutral===.25*b.n)
   assert.equal(b.n,b.held[0]+b.held[1]+b.quick[0]+b.quick[1])
  }
 }
 console.log(arm,Object.entries(metrics).map(([k,f])=>k+' '+fmt(mean(rows,f))).join(' · '))
 console.log('lessons',...['self','prior','later'].map(k=>sum(rows,r=>r[k])))
}
for(const key of ['same','other']){
 const rows=groups.neutral.map(r=>r[key])
 console.log(key,'sightings',sum(rows,r=>r.n),'known',sum(rows,r=>r.known))
 // Every untrained local weight is zero, so prediction is exactly .5.
 const count=sum(rows,r=>r.known)
 console.log('Pooled error when trained',fmt(sum(rows,r=>r.loss.local-.25*(r.n-r.known))/count),
  'seas with examples',rows.filter(r=>r.known).length)
 for(const k of Object.keys(rows[0].loss)){
  console.log(k,fmt(mean(rows,r=>r.loss[k]/r.n)),'minus local',interval(rows.map(r=>(r.loss[k]-r.loss.local)/r.n)),
   rows.filter(r=>r.loss[k]>r.loss.local).length,'local wins')
 }
}
for(const arm of arms.filter(k=>k!=='local')){
 console.log('Local minus',arm,'mean and paired 95% interval')
 for(const [k,f] of Object.entries(metrics))console.log(k,interval(groups.local.map((r,i)=>f(r)-f(groups[arm][i]))))
}
