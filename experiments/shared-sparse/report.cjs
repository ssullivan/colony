'use strict'
const assert=require('node:assert/strict')
const {seeds,labels}=require('./record.cjs')
const {policies}=require('./model.cjs')
function report(data){
 assert.equal(data.length,seeds.length)
 assert(data.every((r,i)=>r.seed===seeds[i]))
 const total=fn=>data.reduce((sum,r)=>sum+fn(r),0)
 const avg=fn=>total(fn)/data.length
 const mean=(k,arm)=>avg(r=>r.arms[arm].loss[k]/r.n[k])
 const fmt=x=>x.toFixed(7)
 console.log('seas',data.length,'frames',total(r=>r.frames),'windows',...[0,1].map(i=>total(r=>r.issued[i])))
 console.log('task | n | observed mean | '+policies.join(' | '),'| rich2048 beats rich512 | rich512 beats native')
 for(let k=0;k<labels.length;k++){
  const count=(a,b)=>total(r=>+(r.arms[a].loss[k]<r.arms[b].loss[k]))
  console.log(labels[k],total(r=>r.n[k]),fmt(total(r=>r.sum[k])/total(r=>r.n[k])),...policies.map(a=>fmt(mean(k,a))),
   count('rich2048','rich512'),count('rich512','native'))
 }
 for(const arm of policies){
  const shared=r=>r.arms[arm].borrowed
  console.log(arm,'danger after call before/after borrowing',fmt(mean(5,arm)),fmt(avg(r=>shared(r)/r.n[5])),
   'better in',total(r=>+(shared(r)<r.arms[arm].loss[5])),
   'shrink only',fmt(avg(r=>r.arms[arm].shrunk/r.n[5])),
   'borrow beats shrink in',total(r=>+(shared(r)<r.arms[arm].shrunk)))
 }
}
if(require.main===module)report(require('./scores.json'))
module.exports=report
