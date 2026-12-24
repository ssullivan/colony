'use strict'
const assert=require('node:assert/strict')
const {seeds}=require('./record.cjs'),{methods}=require('./run.cjs'),{labels}=require('../shared-sparse/record.cjs')
const d=require('./scores.json')
assert.deepEqual(d.map(r=>r.seed),seeds)
const sum=f=>d.reduce((s,r)=>s+f(r),0)
const avg=f=>sum(f)/d.length
const fmt=x=>x.toFixed(7)
const paired=f=>{
 const mean=avg(f)
 const w=2.571*Math.sqrt(avg(r=>(f(r)-mean)**2)/(d.length-1))
 return [mean,mean-w,mean+w].map(fmt).join(' ')
}
console.log('Target | scores | mean weight |',methods.join(' | '))
for(const [k,label] of labels.entries()){
 const s=r=>r.heads[k],loss=(r,a)=>s(r).loss[a]/s(r).n
 assert(d.every(r=>s(r).n>0&&s(r).mix<=s(r).n&&Object.values(s(r).loss).every(Number.isFinite)))
 console.log(label,sum(r=>s(r).n),fmt(avg(r=>s(r).mix/s(r).n)),...methods.map(a=>fmt(avg(r=>loss(r,a)))))
 for(const baseline of ['native','quarter'])console.log('adaptive minus '+baseline,paired(r=>loss(r,'adaptive')-loss(r,baseline)))
}
for(const key of ['quiet','newDanger']){
 console.log(key,sum(r=>r[key].n),...methods.map(a=>fmt(avg(r=>r[key].loss[a]/r[key].n))))
}
console.log('within-fish ranking',sum(r=>r.discrimination.n),sum(r=>r.discrimination.pairs),
 ...methods.map(a=>fmt(avg(r=>r.discrimination.wins[a]/r.discrimination.n))))
for(const key of methods.slice(0,-1)){
 console.log(key,'rank vs chance',paired(r=>r.discrimination.wins[key]/r.discrimination.n-.5))
}
console.log('short danger, full minus bias',paired(r=>(r.heads[0].loss.stock512-r.heads[0].loss.bias)/r.heads[0].n))
console.log('call danger, transfer minus adaptive',paired(r=>(r.heads[5].loss.shared-r.heads[5].loss.adaptive)/r.heads[5].n))
