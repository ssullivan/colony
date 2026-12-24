'use strict'
const assert=require('node:assert/strict')
const {seeds,arms}=require('./temperament-study.cjs')
const rows=require('./temperament-results.json')
const sum=(a,f)=>a.reduce((s,r)=>s+f(r),0)
const mean=(a,f)=>sum(a,f)/a.length
const show=x=>x.toFixed(5)
const groups=Object.fromEntries(arms.map(mode=>[mode,seeds.map(s=>rows.find(r=>r.seed===s&&r.arm===mode))]))
const metrics={startles:r=>r.flinches/r.n,stings:r=>r.stings/r.n,direct:r=>10*(r.visits-2*r.stings)/r.n,
 reserves:r=>r.energy/r.n,survival:r=>100*r.alive/r.n,errors:r=>(r.falseAlarms+r.misses)/r.events}
function interval(d){
 const avg=mean(d,v=>v)
 const width=2.131*Math.sqrt(mean(d,v=>(v-avg)**2)/(d.length-1))
 return [avg,avg-width,avg+width].map(show).join(' ')
}
assert.equal(rows.length,seeds.length*arms.length)
for(const [arm,data] of Object.entries(groups)){
 for(const r of data){
  assert(r&&r.n===93&&r.felt>=r.flinches+r.muted&&r.repeats>0&&r.repeats<=r.events)
  assert(Number.isFinite(r.loss)&&Number.isFinite(r.pooled))
  if(arm==='original')assert.equal(r.felt,0)
  if(arm==='fixed')assert.equal(r.muted,0)
 }
 const total=k=>sum(data,r=>r[k])
 console.log(arm,'means',Object.entries(metrics).map(([k,f])=>k+' '+show(mean(data,f))).join(' · '))
 console.log('Totals',...['felt','flinches','muted','events','recoils','falseAlarms','misses','repeats','known','matches','checks'].map(k=>k+' '+total(k)))
 console.log('individual MSE',show(mean(data,r=>r.loss/r.repeats)),'pooled',show(mean(data,r=>r.pooled/r.repeats)),
  'difference and 95% CI',interval(data.map(r=>(r.loss-r.pooled)/r.repeats)))
 for(const t of ['firstMatch','firstError'])console.log(t,'then wrong, right',...[0,1].map(i=>sum(data,r=>r[t][i])))
}
for(const arm of ['fixed','shared','original']){
 console.log('adaptive minus',arm,'mean and 95% CI')
 for(const [k,f] of Object.entries(metrics))console.log(k,interval(groups.adaptive.map((r,i)=>f(r)-f(groups[arm][i]))))
}
