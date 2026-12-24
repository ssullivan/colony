'use strict'
const assert=require('node:assert/strict'),data=require('./food-oracle.json')
const {seeds}=require('./food-oracle.cjs')
const sum=(a,f)=>a.reduce((s,r)=>s+f(r),0)
const mean=(a,f)=>sum(a,f)/a.length
const median=(a,f)=>{
 const v=a.map(f).sort((a,b)=>a-b)
 return (v[Math.floor(v.length/2)]+v[Math.floor((v.length-1)/2)])/2
}
const rounded=n=>+n.toFixed(3)
assert.deepEqual(data.map(r=>r.seed),seeds)
function paired(groups,key){
 const xs=groups.map(([a,b])=>b[key]-a[key]),avg=mean(xs,x=>x)
 assert.equal(xs.length,12)
 const d=2.201*Math.sqrt(sum(xs,x=>(x-avg)**2)/132)
 return [avg,avg-d,avg+d].map(rounded).join(' ')+' / '+[xs.filter(x=>x>1e-7).length,xs.filter(x=>x< -1e-7).length].join(' vs ')
}
const cases=data.flatMap(r=>r.patch.filter(Boolean)),deaths=data.flatMap(r=>r.deaths)
const total=k=>sum(data,r=>r[k])
console.log('Reached, alive at cutoff, deaths, median age at death, bites among deaths (mean, median, none)',
 total('seen'),total('alive'),deaths.length,median(deaths,r=>r.age),mean(deaths,r=>r.bites),median(deaths,r=>r.bites),deaths.filter(r=>!r.bites).length)
console.log('Bites, harmful, summed loss, break-even cost per sample',total('bites'),total('negative'),total('harm'),total('harm')/total('bites'))
console.log('Offers, stocked, swept',total('offers'),total('full'),total('swept'))
const metrics=['net','absorbed','fees','payload','bites','negative','ticks','nausea','hunger']
function line(label,rows){
 console.log(label,metrics.map(k=>rounded(mean(rows,r=>r[k]))).join(' '),'dead',rows.filter(r=>r.died).length)
}
for(const r of cases){
 assert.equal(r.control.full,r.test.full)
 assert.equal(r.control.usual,r.test.usual)
 assert.equal(r.test.actual,3);assert.notEqual(r.control.actual,3)
}
console.log('Paired sweep opportunities, stocked, uncovered, self, other, ordinarily swept',cases.length,
 cases.filter(r=>r.test.full).length,cases.filter(r=>r.test.recovery?.found).length,
 cases.filter(r=>r.test.recovery?.eater===r.id).length,
 cases.filter(r=>r.test.recovery?.eater!=null&&r.test.recovery.eater!==r.id).length,
 cases.filter(r=>r.test.usual===3).length)
const ordinary=r=>r.test.usual===3?r.test:r.control
const oracle=r=>r.test.full?r.test:r.control
const mix=(a,b,t)=>Object.fromEntries(metrics.map(k=>[k,a[k]*(1-t)+b[k]*t]))
const byWorld=data.map(r=>r.patch.filter(Boolean))
assert(byWorld.every(group=>group.length===2))
const rate=mean(cases,r=>+r.test.full)
const random=r=>mix(r.control,r.test,rate)
console.log(metrics.join(' '))
line('ordinary',cases.map(ordinary));line('sweep',cases.map(r=>r.test))
line('pass',cases.map(r=>r.control));line('cache oracle',cases.map(oracle))
console.log('blind, matched expected sweep count',metrics.map(k=>rounded(mean(cases,r=>random(r)[k]))))
for(const [name,policy] of [['ordinary',ordinary],['blind',random],['always',r=>r.test],['never',r=>r.control]]){
 const groups=byWorld.map(pair=>[policy,oracle].map(f=>mix(f(pair[0]),f(pair[1]),.5)))
 console.log('cache minus',name,paired(groups,'net'))
}
const taste=data.map(r=>r.taste)
assert(taste.every(r=>r.control.first===r.test.first))
line('normal',taste.map(r=>r.control))
line('refusal',taste.map(r=>r.test))
console.log('refusals / fish',sum(taste,r=>r.test.refused),taste.filter(r=>r.test.refused).length)
console.log('taste minus normal',paired(taste.map(r=>[r.control,r.test]),'net'))
if(process.argv.includes('--patch'))process.exit()
const rows=require('./food-focus.json')
assert.deepEqual(rows.map(r=>r.seed),seeds)
rows.forEach((r,j)=>assert(!r.missing&&r.id===taste[j].id&&r.t===taste[j].t))
for(const key of ['nearest','informed']){
 line(key,rows.map(r=>r[key]))
 console.log('opportunities & changed',sum(rows,r=>r[key].opportunities),sum(rows,r=>r[key].changed))
 console.log(key,'minus normal',paired(rows.map((r,i)=>[taste[i].control,r[key]]),'net'))
}
console.log('informed minus nearest',paired(rows.map(r=>[r.nearest,r.informed]),'net'))
