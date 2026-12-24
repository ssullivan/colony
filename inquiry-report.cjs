'use strict'
const assert=require('node:assert/strict')
const data=require('./inquiry-results.json')
const {seeds,arms}=require('./inquiry-study.cjs')
const groups=Object.fromEntries(arms.map(k=>[k,seeds.map(seed=>data.find(r=>r.seed===seed&&r.arm===k))]))
const sum=(rows,f)=>rows.reduce((s,r)=>s+f(r),0)
const mean=(rows,f)=>sum(rows,f)/rows.length
const fmt=x=>x.toFixed(5)
function paired(d){
 assert.equal(d.length,16)
 const avg=mean(d,x=>x),half=2.131*Math.sqrt(mean(d,x=>(x-avg)**2)/(d.length-1))
 return [avg,avg-half,avg+half].map(fmt).join(' ')
}
const metrics={answers:r=>r.resolved/r.n,later:r=>r.later/r.n,pairs:r=>(r.prior+r.later)/r.n,
 stings:r=>r.stings/r.n,direct:r=>r.direct/r.n,alive:r=>100*r.alive/r.n,exposure:r=>r.ache/r.n,
 reserves:r=>r.energy/r.n,births:r=>r.births/r.n,loss:r=>r.loss/r.seen,reused:r=>r.reused/r.n}
assert.equal(data.length,seeds.length*arms.length)
for(const [arm,rows] of Object.entries(groups)){
 for(const r of rows){
  assert(r.n===93&&r.seen>0&&r.reused<=r.known&&r.known<=r.seen)
  assert(r.attempts>=r.contacts&&r.contacts>=r.resolved&&r.later>=r.resolved)
  assert.equal(r.direct,10*(r.visits-r.taps-2*(r.stings-r.tapStings))-r.taps)
  assert(Math.abs((r.loss-r.without)-(r.reusedLoss-r.reusedWithout))<1e-10)
  if(arm==='passive')assert(!r.attempts&&!r.reused)
 }
 console.log(arm,Object.entries(metrics).map(([k,f])=>k+' '+fmt(mean(rows,f))).join(' · '))
 const total=k=>sum(rows,r=>r[k])
 console.log(['visits','taps','tapStings','attempts','strokes','contacts','resolved','prior','later','seen','known','reused'].map(k=>k+' '+total(k)).join(' '))
 console.log('shadow',fmt(mean(rows,r=>r.without/r.seen)),'actual minus shadow',paired(rows.map(r=>(r.loss-r.without)/r.seen)),
  'seas with reuse',rows.filter(r=>r.reused).length)
 if(total('reused'))console.log('changed subset',...['reusedLoss','reusedWithout'].map(k=>fmt(total(k)/total('reused'))))
}
for(const arm of arms.filter(k=>k!=='tap')){
 console.log('Matching taps minus',arm,'mean and paired 95% interval')
 for(const [k,f] of Object.entries(metrics))console.log(k,paired(groups.tap.map((r,i)=>f(r)-f(groups[arm][i]))))
}
